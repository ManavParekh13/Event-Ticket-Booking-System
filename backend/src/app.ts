import express, { type Express } from 'express';
import type { PrismaClient } from './db/prisma.js';
import { errorHandler } from './http/middleware/error-handler.js';
import { notFound } from './http/middleware/not-found.js';
import type { Clock } from './lib/clock.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createTokenService } from './modules/auth/token.js';
import { createBookingsRouter } from './modules/bookings/bookings.routes.js';
import { createBookingsService } from './modules/bookings/bookings.service.js';
import { createEventsRouter } from './modules/events/events.routes.js';
import { createEventsService } from './modules/events/events.service.js';
import { createHealthRouter } from './modules/health/health.routes.js';

export interface AuthConfig {
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  bcryptRounds: number;
  /** Login + registration attempts allowed per client IP every 15 minutes. */
  attemptsPerWindow: number;
}

export interface AppDependencies {
  prisma: PrismaClient;
  clock: Clock;
  auth: AuthConfig;
}

/**
 * Composition root: builds the Express app from injected dependencies so tests can
 * supply their own database, clock and secrets.
 */
export function createApp({ prisma, clock, auth }: AppDependencies): Express {
  const tokens = createTokenService({
    secret: auth.jwtSecret,
    expiresInSeconds: auth.jwtExpiresInSeconds,
    clock,
  });
  const authService = createAuthService({ prisma, tokens, bcryptRounds: auth.bcryptRounds });

  const eventsService = createEventsService({ prisma, clock });
  const bookingsService = createBookingsService({ prisma, clock });

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.use('/api/health', createHealthRouter(prisma));
  app.use('/api/auth', createAuthRouter(authService, auth.attemptsPerWindow));
  app.use('/api', createBookingsRouter(bookingsService, tokens));
  app.use('/api/events', createEventsRouter(eventsService, tokens));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
