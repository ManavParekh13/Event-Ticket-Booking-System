import { z } from 'zod';
import { isForeignKeyViolation, isRecordNotFound, isUniqueViolation } from '../../db/errors.js';
import type { PrismaClient } from '../../db/prisma.js';
import type { Event } from '../../generated/prisma/client.js';
import type { Clock } from '../../lib/clock.js';
import { AppError } from '../../lib/errors.js';
import type { CreateEventInput, SearchEventsFilters, UpdateEventInput } from './events.schema.js';
import { assertStartsInFuture } from './events.rules.js';

/** API representation: prices as plain numbers (DECIMAL(10,2) fits a double exactly enough). */
export function toEventResponse(event: Event) {
  return { ...event, ticketPrice: event.ticketPrice.toNumber() };
}

const codeTaken = (code: string) =>
  new AppError(409, 'EVENT_CODE_TAKEN', `An event with code ${code} already exists.`);

export const eventNotFound = () => new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.');

/** Ids are UUIDs; anything else cannot exist, so it is a 404 rather than a database error. */
export const isUuid = (id: string) => z.uuid().safeParse(id).success;

export function createEventsService({ prisma, clock }: { prisma: PrismaClient; clock: Clock }) {
  /** All filters are optional and combined with AND; PostgreSQL does the filtering. */
  async function search({ q, venue, category, from, to, minPrice, maxPrice }: SearchEventsFilters) {
    const events = await prisma.event.findMany({
      where: {
        // Only upcoming events, even if the requested range starts in the past.
        startsAt: { gt: clock(), gte: from, lte: to },
        name: q ? { contains: q, mode: 'insensitive' } : undefined,
        venue: venue ? { contains: venue, mode: 'insensitive' } : undefined,
        category,
        ticketPrice: { gte: minPrice, lte: maxPrice },
      },
      orderBy: { startsAt: 'asc' },
    });
    return events.map(toEventResponse);
  }

  return {
    async create(input: CreateEventInput) {
      assertStartsInFuture(input.startsAt, clock());
      try {
        return toEventResponse(await prisma.event.create({ data: input }));
      } catch (error) {
        if (isUniqueViolation(error)) throw codeTaken(input.code);
        throw error;
      }
    },

    async update(id: string, { seatsAvailable: _never, ...changes }: UpdateEventInput) {
      if (!isUuid(id)) throw eventNotFound();
      if (changes.startsAt) assertStartsInFuture(changes.startsAt, clock());
      try {
        return toEventResponse(await prisma.event.update({ where: { id }, data: changes }));
      } catch (error) {
        if (isRecordNotFound(error)) throw eventNotFound();
        if (isUniqueViolation(error)) throw codeTaken(changes.code!);
        throw error;
      }
    },

    /**
     * Deletes the event and its cancelled bookings in one transaction. Confirmed bookings
     * are never deleted: the foreign key rejects the event delete (even for a booking
     * committed a moment ago) and the whole transaction rolls back.
     */
    async remove(id: string) {
      if (!isUuid(id)) throw eventNotFound();
      try {
        await prisma.$transaction(async (tx) => {
          await tx.booking.deleteMany({ where: { eventId: id, status: 'CANCELLED' } });
          await tx.event.delete({ where: { id } });
        });
      } catch (error) {
        if (isRecordNotFound(error)) throw eventNotFound();
        if (isForeignKeyViolation(error)) {
          throw new AppError(
            409,
            'EVENT_HAS_BOOKINGS',
            'This event has confirmed bookings and cannot be deleted.',
          );
        }
        throw error;
      }
    },

    /** Atomic increment, so it is safe alongside concurrent bookings. */
    async addSeats(id: string, seats: number) {
      if (!isUuid(id)) throw eventNotFound();
      try {
        return toEventResponse(
          await prisma.event.update({
            where: { id },
            data: { seatsAvailable: { increment: seats } },
          }),
        );
      } catch (error) {
        if (isRecordNotFound(error)) throw eventNotFound();
        throw error;
      }
    },

    /** The dashboard list: every upcoming event, i.e. a search without filters. */
    listUpcoming: () => search({}),
    search,
  };
}

export type EventsService = ReturnType<typeof createEventsService>;
