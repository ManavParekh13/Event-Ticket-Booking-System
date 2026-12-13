import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createPrismaClient } from '../../src/db/prisma.js';
import { buildTestApp } from '../helpers/app.js';

describe('GET /api/health', () => {
  const prisma = createPrismaClient(process.env.DATABASE_URL!);
  // Port 1 is never a PostgreSQL server, so every query fails with a connection error.
  const unreachablePrisma = createPrismaClient('postgresql://nobody:nothing@127.0.0.1:1/none');

  afterAll(async () => {
    await Promise.all([prisma.$disconnect(), unreachablePrisma.$disconnect()]);
  });

  it('reports ok when the database answers a query', async () => {
    const response = await request(buildTestApp(prisma)).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('reports 503 when the database cannot be reached', async () => {
    const response = await request(buildTestApp(unreachablePrisma)).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'error', database: 'down' });
  });
});

describe('unknown routes', () => {
  it('answer 404 with the standard JSON error shape', async () => {
    const prisma = createPrismaClient(process.env.DATABASE_URL!);
    const response = await request(buildTestApp(prisma)).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /api/does-not-exist not found' },
    });
  });
});

describe('request bodies the JSON parser refuses', () => {
  it('answer 413 PAYLOAD_TOO_LARGE for an oversized body instead of a server error', async () => {
    const prisma = createPrismaClient(process.env.DATABASE_URL!);
    const response = await request(buildTestApp(prisma))
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'x'.repeat(200_000) });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    await prisma.$disconnect();
  });
});

describe('response headers', () => {
  it('do not advertise the server framework', async () => {
    const prisma = createPrismaClient(process.env.DATABASE_URL!);
    const response = await request(buildTestApp(prisma)).get('/api/health');

    expect(response.headers['x-powered-by']).toBeUndefined();
    await prisma.$disconnect();
  });
});

describe('cross-origin requests', () => {
  const prisma = createPrismaClient(process.env.DATABASE_URL!);
  afterAll(() => prisma.$disconnect());
  const allowed = 'https://tickets.example.com';
  const app = buildTestApp(prisma, { corsOrigins: [allowed] });

  it('answer a preflight from an allowed origin with the methods and headers the client needs', async () => {
    const response = await request(app)
      .options('/api/events')
      .set('Origin', allowed)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(allowed);
    expect(response.headers['access-control-allow-methods']).toContain('DELETE');
    expect(response.headers['access-control-allow-headers']).toMatch(/authorization/i);
  });

  it('let an allowed origin read responses', async () => {
    const response = await request(app).get('/api/health').set('Origin', allowed);

    expect(response.headers['access-control-allow-origin']).toBe(allowed);
    expect(response.headers.vary).toMatch(/origin/i);
  });

  it('give no cross-origin permission to any other origin', async () => {
    const response = await request(app)
      .options('/api/events')
      .set('Origin', 'https://evil.example.com')
      .set('Access-Control-Request-Method', 'POST');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});
