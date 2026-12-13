import express, { type Express } from 'express';
import type { PrismaClient } from './db/prisma.js';
import { errorHandler } from './http/middleware/error-handler.js';
import { notFound } from './http/middleware/not-found.js';
import type { Clock } from './lib/clock.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createHealthRouter } from './modules/health/health.routes.js';

export interface AuthConfig {
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  bcryptRounds: number;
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
export function createApp({ prisma, auth }: AppDependencies): Express {
  const authService = createAuthService({ prisma, bcryptRounds: auth.bcryptRounds });

  const app = express();
  app.use(express.json());

  app.use('/api/health', createHealthRouter(prisma));
  app.use('/api/auth', createAuthRouter(authService));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
