import { isForeignKeyViolation } from '../../db/errors.js';
import type { PrismaClient } from '../../db/prisma.js';
import type { Booking, Event, Prisma } from '../../generated/prisma/client.js';
import type { Clock } from '../../lib/clock.js';
import { AppError } from '../../lib/errors.js';
import { isUuid } from '../../lib/uuid.js';
import { eventNotFound, toEventResponse } from '../events/events.service.js';
import { reserveSeats } from '../events/seat-inventory.js';

export function toBookingResponse(booking: Booking & { event: Event }) {
  return {
    ...booking,
    unitPrice: booking.unitPrice.toNumber(),
    totalPrice: booking.totalPrice.toNumber(),
    event: toEventResponse(booking.event),
  };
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
        return toBookingResponse(booking);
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
  };
}

export type BookingsService = ReturnType<typeof createBookingsService>;
