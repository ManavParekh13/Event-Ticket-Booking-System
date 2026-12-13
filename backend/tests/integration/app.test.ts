import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createPrismaClient } from '../../src/db/prisma.js';

describe('GET /api/health', () => {
  const prisma = createPrismaClient(process.env.DATABASE_URL!);
  // Port 1 is never a PostgreSQL server, so every query fails with a connection error.
  const unreachablePrisma = createPrismaClient('postgresql://nobody:nothing@127.0.0.1:1/none');

  afterAll(async () => {
    await Promise.all([prisma.$disconnect(), unreachablePrisma.$disconnect()]);
  });

  it('reports ok when the database answers a query', async () => {
    const response = await request(createApp({ prisma })).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('reports 503 when the database cannot be reached', async () => {
    const response = await request(createApp({ prisma: unreachablePrisma })).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'error', database: 'down' });
  });
});

describe('unknown routes', () => {
  it('answer 404 with the standard JSON error shape', async () => {
    const prisma = createPrismaClient(process.env.DATABASE_URL!);
    const response = await request(createApp({ prisma })).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /api/does-not-exist not found' },
    });
  });
});
