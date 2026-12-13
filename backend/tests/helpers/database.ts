import { afterAll, beforeEach } from 'vitest';
import { createPrismaClient, type PrismaClient } from '../../src/db/prisma.js';

/**
 * Gives a test file a Prisma client on the test database and empties the domain
 * tables before each test, so tests never depend on each other's rows.
 */
export function useTestDatabase(): PrismaClient {
  const prisma = createPrismaClient(process.env.DATABASE_URL!);

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE TABLE bookings, events, users CASCADE');
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  return prisma;
}
