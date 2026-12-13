import { Router } from 'express';
import type { PrismaClient } from '../../db/prisma.js';

/** Liveness plus a real database round-trip, used by local checks and the hosting platform. */
export function createHealthRouter(prisma: PrismaClient): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'up' });
    } catch {
      res.status(503).json({ status: 'error', database: 'down' });
    }
  });

  return router;
}
