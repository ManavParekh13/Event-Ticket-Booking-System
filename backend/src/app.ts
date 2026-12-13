import express, { type Express } from 'express';
import type { PrismaClient } from './db/prisma.js';
import { notFound } from './http/middleware/not-found.js';
import { createHealthRouter } from './modules/health/health.routes.js';

export interface AppDependencies {
  prisma: PrismaClient;
}

/**
 * Composition root: builds the Express app from injected dependencies so tests can
 * supply their own database client (and, later, a controllable clock).
 */
export function createApp({ prisma }: AppDependencies): Express {
  const app = express();
  app.use(express.json());

  app.use('/api/health', createHealthRouter(prisma));

  app.use(notFound);
  return app;
}
