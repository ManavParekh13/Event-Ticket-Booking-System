import type { PrismaClient } from '../../src/db/prisma.js';
import type { Prisma } from '../../src/generated/prisma/client.js';

/** Valid event data; override only the fields a test is about. */
export function eventData(
  overrides: Partial<Prisma.EventCreateInput> = {},
): Prisma.EventCreateInput {
  return {
    code: 'ROCK-2027',
    name: 'Rock Night',
    venue: 'Arena',
    category: 'CONCERT',
    startsAt: new Date('2027-06-01T18:30:00Z'),
    ticketPrice: '49.99',
    seatsAvailable: 100,
    ...overrides,
  };
}

export function createUser(prisma: PrismaClient, overrides: Partial<Prisma.UserCreateInput> = {}) {
  return prisma.user.create({
    data: { name: 'Ada', email: 'ada@example.com', passwordHash: 'hash', ...overrides },
  });
}

export function createEvent(
  prisma: PrismaClient,
  overrides: Partial<Prisma.EventCreateInput> = {},
) {
  return prisma.event.create({ data: eventData(overrides) });
}

/** A user and an event to attach bookings to. */
export async function createUserAndEvent(prisma: PrismaClient) {
  const [user, event] = await Promise.all([createUser(prisma), createEvent(prisma)]);
  return { user, event };
}
