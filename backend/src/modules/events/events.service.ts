import { isUniqueViolation } from '../../db/errors.js';
import type { PrismaClient } from '../../db/prisma.js';
import type { Event } from '../../generated/prisma/client.js';
import type { Clock } from '../../lib/clock.js';
import { AppError } from '../../lib/errors.js';
import type { CreateEventInput, SearchEventsFilters } from './events.schema.js';
import { assertStartsInFuture } from './events.rules.js';

/** API representation: prices as plain numbers (DECIMAL(10,2) fits a double exactly enough). */
export function toEventResponse(event: Event) {
  return { ...event, ticketPrice: event.ticketPrice.toNumber() };
}

const codeTaken = (code: string) =>
  new AppError(409, 'EVENT_CODE_TAKEN', `An event with code ${code} already exists.`);

export function createEventsService({ prisma, clock }: { prisma: PrismaClient; clock: Clock }) {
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

    async listUpcoming() {
      const events = await prisma.event.findMany({
        where: { startsAt: { gt: clock() } },
        orderBy: { startsAt: 'asc' },
      });
      return events.map(toEventResponse);
    },

    /** All filters are optional and combined with AND; PostgreSQL does the filtering. */
    async search({ q, venue, category, from, to, minPrice, maxPrice }: SearchEventsFilters) {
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
    },
  };
}

export type EventsService = ReturnType<typeof createEventsService>;
