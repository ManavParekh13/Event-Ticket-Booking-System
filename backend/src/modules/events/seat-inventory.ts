import type { PrismaClient } from '../../db/prisma.js';
import type { Event, Prisma } from '../../generated/prisma/client.js';

/** Works with the root client or inside a caller's transaction. */
type Db = PrismaClient | Prisma.TransactionClient;

export interface SeatReservation {
  eventId: string;
  tickets: number;
  now: Date;
}

/**
 * Atomically takes `tickets` seats from an event that has not started yet.
 *
 * The availability check and the decrement are one conditional UPDATE, so PostgreSQL's
 * row lock serialises concurrent reservations: each one re-checks `seats_available`
 * against the latest committed value and can never drive it below zero (overselling).
 *
 * @returns the updated event (its ticketPrice is the price to charge), or null when the
 *          event does not exist, has started, or has too few seats. Nothing changes then.
 */
export async function reserveSeats(
  db: Db,
  { eventId, tickets, now }: SeatReservation,
): Promise<Event | null> {
  const [updated] = await db.event.updateManyAndReturn({
    where: { id: eventId, seatsAvailable: { gte: tickets }, startsAt: { gt: now } },
    data: { seatsAvailable: { decrement: tickets } },
  });
  return updated ?? null;
}
