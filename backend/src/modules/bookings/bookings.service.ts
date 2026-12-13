import { isForeignKeyViolation } from '../../db/errors.js';
import type { PrismaClient } from '../../db/prisma.js';
import type { Booking, Event, Prisma } from '../../generated/prisma/client.js';
import type { Clock } from '../../lib/clock.js';
import { AppError } from '../../lib/errors.js';
import { isUuid } from '../../lib/uuid.js';
import { eventNotFound, toEventResponse } from '../events/events.service.js';
import { reserveSeats } from '../events/seat-inventory.js';
import { isCancellable } from './bookings.rules.js';

/** `cancellable` is computed here so clients never re-implement the cancellation rule. */
export function toBookingResponse(booking: Booking & { event: Event }, now: Date) {
  return {
    ...booking,
    unitPrice: booking.unitPrice.toNumber(),
    totalPrice: booking.totalPrice.toNumber(),
    cancellable: isCancellable(booking.status, booking.event.startsAt, now),
    event: toEventResponse(booking.event),
  };
}

const bookingNotFound = () => new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');

/** Called only after a cancellation changed nothing: re-reads the booking to say why. */
async function notCancellableReason(
  tx: Prisma.TransactionClient,
  bookingId: string,
  userId: string,
): Promise<AppError> {
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
    include: { event: true },
  });
  if (!booking) return bookingNotFound();
  if (booking.userId !== userId) {
    return new AppError(
      403,
      'NOT_BOOKING_OWNER',
      'Only the person who made a booking can cancel it.',
    );
  }
  if (booking.status === 'CANCELLED') {
    return new AppError(409, 'BOOKING_ALREADY_CANCELLED', 'This booking is already cancelled.');
  }
  return new AppError(
    409,
    'EVENT_STARTED',
    'The event has started, so this booking can no longer be cancelled.',
  );
}

/** Called only after a reservation failed: re-reads the event to tell the user why. */
async function unavailableReason(
  tx: Prisma.TransactionClient,
  eventId: string,
  now: Date,
): Promise<AppError> {
  const event = await tx.event.findUnique({ where: { id: eventId } });
  if (!event) return eventNotFound();
  if (event.startsAt <= now) {
    return new AppError(409, 'EVENT_STARTED', 'This event has already started.');
  }
  if (event.seatsAvailable === 0) {
    return new AppError(409, 'SOLD_OUT', 'This event is sold out.');
  }
  const seats = event.seatsAvailable === 1 ? '1 seat is' : `${event.seatsAvailable} seats are`;
  return new AppError(409, 'NOT_ENOUGH_SEATS', `Only ${seats} available.`);
}

export function createBookingsService({ prisma, clock }: { prisma: PrismaClient; clock: Clock }) {
  return {
    /**
     * Reserves the seats and records the booking in one transaction: if the insert fails,
     * the seat decrement is rolled back. The conditional UPDATE in reserveSeats is what
     * prevents overselling; the price comes from that same statement's RETURNING row.
     */
    async book({ userId, eventId, tickets }: { userId: string; eventId: string; tickets: number }) {
      if (!isUuid(eventId)) throw eventNotFound();
      const now = clock();
      try {
        const booking = await prisma.$transaction(async (tx) => {
          const event = await reserveSeats(tx, { eventId, tickets, now });
          if (!event) throw await unavailableReason(tx, eventId, now);

          return tx.booking.create({
            data: {
              userId,
              eventId,
              tickets,
              unitPrice: event.ticketPrice,
              totalPrice: event.ticketPrice.mul(tickets),
              bookedAt: now,
            },
            include: { event: true },
          });
        });
        return toBookingResponse(booking, now);
      } catch (error) {
        // The event row is locked by the reservation, so the only reference that can be
        // missing is the user: their account was removed while their token is still valid.
        if (isForeignKeyViolation(error)) {
          throw new AppError(
            401,
            'AUTH_REQUIRED',
            'Your account no longer exists. Please sign in again.',
          );
        }
        throw error;
      }
    },

    async listMine(userId: string) {
      const bookings = await prisma.booking.findMany({
        where: { userId },
        include: { event: true },
        orderBy: { bookedAt: 'desc' },
      });
      const now = clock();
      return bookings.map((booking) => toBookingResponse(booking, now));
    },

    /**
     * One transaction: a conditional UPDATE flips CONFIRMED -> CANCELLED only for the owner
     * and only before the event starts; seats are returned only if that row changed. Two
     * simultaneous cancels cannot both see CONFIRMED, so seats come back exactly once.
     */
    async cancel({ userId, bookingId }: { userId: string; bookingId: string }) {
      if (!isUuid(bookingId)) throw bookingNotFound();
      const now = clock();
      const booking = await prisma.$transaction(async (tx) => {
        const [cancelled] = await tx.booking.updateManyAndReturn({
          where: {
            id: bookingId,
            userId,
            status: 'CONFIRMED',
            event: { startsAt: { gt: now } },
          },
          data: { status: 'CANCELLED', cancelledAt: now },
        });
        if (!cancelled) throw await notCancellableReason(tx, bookingId, userId);

        await tx.event.update({
          where: { id: cancelled.eventId },
          data: { seatsAvailable: { increment: cancelled.tickets } },
        });
        return tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { event: true } });
      });
      return toBookingResponse(booking, now);
    },
  };
}

export type BookingsService = ReturnType<typeof createBookingsService>;
