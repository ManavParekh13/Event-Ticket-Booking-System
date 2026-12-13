import type { Express } from 'express';
import { createApp, type AppDependencies } from '../../src/app.js';
import type { PrismaClient } from '../../src/db/prisma.js';
import { systemClock } from '../../src/lib/clock.js';

/** Auth settings for tests: a fixed secret and the cheapest bcrypt cost. */
export const testAuthConfig = {
  jwtSecret: 'integration-test-secret-of-at-least-32-chars',
  jwtExpiresInSeconds: 3600,
  bcryptRounds: 4,
  // High enough that ordinary tests never hit the limit; rate-limit tests lower it.
  attemptsPerWindow: 1000,
};

/** The real application wired to the test database; override the clock to control time. */
export function buildTestApp(
  prisma: PrismaClient,
  overrides: Partial<AppDependencies> = {},
): Express {
  return createApp({ prisma, clock: systemClock, auth: testAuthConfig, ...overrides });
}
