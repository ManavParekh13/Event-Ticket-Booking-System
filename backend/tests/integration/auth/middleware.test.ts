import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { authenticate, requireRole } from '../../../src/http/middleware/authenticate.js';
import { errorHandler } from '../../../src/http/middleware/error-handler.js';
import { createTokenService } from '../../../src/modules/auth/token.js';

const now = new Date('2027-01-01T12:00:00Z');
const tokens = createTokenService({
  secret: 'middleware-test-secret-of-at-least-32-chars',
  expiresInSeconds: 3600,
  clock: () => now,
});

// A minimal app exercising the real middleware: one route for any user, one for admins.
const app = express();
app.get('/me', authenticate(tokens), (req, res) => {
  res.json(req.auth);
});
app.get('/admin', authenticate(tokens), requireRole('ADMIN'), (_req, res) => {
  res.json({ ok: true });
});
app.use(errorHandler);

const userId = '7b0c0d4e-1b7a-4f5e-9a51-3f1f1f1f1f1f';
const userToken = tokens.issue({ id: userId, role: 'USER' });
const adminToken = tokens.issue({ id: userId, role: 'ADMIN' });

describe('authenticate', () => {
  it('exposes the user id and role from a valid bearer token', async () => {
    const response = await request(app).get('/me').set('Authorization', `Bearer ${userToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId, role: 'USER' });
  });

  it('accepts the scheme name in any case', async () => {
    const response = await request(app).get('/me').set('Authorization', `bearer ${userToken}`);

    expect(response.status).toBe(200);
  });

  it('answers 401 AUTH_REQUIRED when no token is sent', async () => {
    const response = await request(app).get('/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });

  it.each([
    ['another scheme', `Basic ${userToken}`],
    ['a scheme without a token', 'Bearer'],
    ['a token that is not a JWT', 'Bearer not-a-jwt'],
    ['extra parts', `Bearer ${userToken} extra`],
  ])('answers 401 INVALID_TOKEN for %s', async (_case, header) => {
    const response = await request(app).get('/me').set('Authorization', header);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
  });

  it('answers 401 TOKEN_EXPIRED for an expired token', async () => {
    const expired = createTokenService({
      secret: 'middleware-test-secret-of-at-least-32-chars',
      expiresInSeconds: 3600,
      clock: () => new Date(now.getTime() - 2 * 3600 * 1000),
    }).issue({ id: userId, role: 'USER' });

    const response = await request(app).get('/me').set('Authorization', `Bearer ${expired}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('TOKEN_EXPIRED');
  });
});

describe('requireRole', () => {
  it('lets an admin through', async () => {
    const response = await request(app).get('/admin').set('Authorization', `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
  });

  it('answers 403 FORBIDDEN to a signed-in user without the role', async () => {
    const response = await request(app).get('/admin').set('Authorization', `Bearer ${userToken}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('answers 401, not 403, when nobody is signed in', async () => {
    const response = await request(app).get('/admin');

    expect(response.status).toBe(401);
  });
});
