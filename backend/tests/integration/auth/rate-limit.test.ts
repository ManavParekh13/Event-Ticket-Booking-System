import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp, testAuthConfig } from '../../helpers/app.js';
import { useTestDatabase } from '../../helpers/database.js';

const prisma = useTestDatabase();

describe('auth rate limiting', () => {
  it('blocks further login attempts from the same client after the limit, to stop password guessing', async () => {
    const app = buildTestApp(prisma, { auth: { ...testAuthConfig, attemptsPerWindow: 3 } });
    const guess = () =>
      request(app).post('/api/auth/login').send({ email: 'ada@example.com', password: 'guess' });

    const statuses = [];
    for (let attempt = 0; attempt < 4; attempt++) statuses.push((await guess()).status);

    expect(statuses).toEqual([401, 401, 401, 429]);
  });

  it('answers 429 in the standard error shape and counts registrations too', async () => {
    const app = buildTestApp(prisma, { auth: { ...testAuthConfig, attemptsPerWindow: 1 } });
    await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'x' });

    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'long enough' });

    expect(response.status).toBe(429);
    expect(response.body).toEqual({
      error: { code: 'TOO_MANY_REQUESTS', message: expect.any(String) },
    });
  });

  it('counts each client separately behind a trusted proxy such as a hosting load balancer', async () => {
    const app = buildTestApp(prisma, {
      auth: { ...testAuthConfig, attemptsPerWindow: 1 },
      trustProxy: 1,
    });
    const guessFrom = (ip: string) =>
      request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ email: 'ada@example.com', password: 'guess' });

    expect((await guessFrom('203.0.113.1')).status).toBe(401);
    expect((await guessFrom('203.0.113.2')).status).toBe(401);
    expect((await guessFrom('203.0.113.1')).status).toBe(429);
  });

  it('ignores X-Forwarded-For when no proxy is trusted, so a client cannot dodge the limit', async () => {
    const app = buildTestApp(prisma, { auth: { ...testAuthConfig, attemptsPerWindow: 1 } });
    const guessFrom = (ip: string) =>
      request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ email: 'ada@example.com', password: 'guess' });

    expect((await guessFrom('203.0.113.1')).status).toBe(401);
    expect((await guessFrom('203.0.113.2')).status).toBe(429);
  });
});
