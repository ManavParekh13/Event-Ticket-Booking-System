import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../../../src/modules/auth/password.js';
import { createTokenService } from '../../../src/modules/auth/token.js';
import { systemClock } from '../../../src/lib/clock.js';
import { buildTestApp, testAuthConfig } from '../../helpers/app.js';
import { useTestDatabase } from '../../helpers/database.js';
import { createUser } from '../../helpers/fixtures.js';

const prisma = useTestDatabase();
const app = buildTestApp(prisma);
const tokens = createTokenService({
  secret: testAuthConfig.jwtSecret,
  expiresInSeconds: testAuthConfig.jwtExpiresInSeconds,
  clock: systemClock,
});

const password = 'correct horse battery';
const login = (body: unknown) =>
  request(app)
    .post('/api/auth/login')
    .send(body as object);

beforeEach(async () => {
  await createUser(prisma, {
    email: 'ada@example.com',
    passwordHash: await hashPassword(password, testAuthConfig.bcryptRounds),
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token and the user, without password data', async () => {
    const response = await login({ email: 'ada@example.com', password });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      token: expect.any(String),
      user: {
        id: expect.any(String),
        name: 'Ada',
        email: 'ada@example.com',
        role: 'USER',
        createdAt: expect.any(String),
      },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/password|\$2b\$/i);
  });

  it('issues a token that identifies the user and their role', async () => {
    const response = await login({ email: 'ada@example.com', password });

    expect(tokens.verify(response.body.token)).toEqual({
      userId: response.body.user.id,
      role: 'USER',
    });
  });

  it('puts the ADMIN role in an admin token', async () => {
    await createUser(prisma, {
      email: 'admin@example.com',
      role: 'ADMIN',
      passwordHash: await hashPassword(password, testAuthConfig.bcryptRounds),
    });

    const response = await login({ email: 'admin@example.com', password });

    expect(tokens.verify(response.body.token).role).toBe('ADMIN');
  });

  it('matches the email regardless of case and surrounding spaces', async () => {
    const response = await login({ email: ' ADA@Example.com ', password });

    expect(response.status).toBe(200);
  });

  it('gives the same 401 for a wrong password and an unknown email, so accounts cannot be probed', async () => {
    const wrongPassword = await login({ email: 'ada@example.com', password: 'wrong password' });
    const unknownEmail = await login({ email: 'nobody@example.com', password });

    const expected = {
      error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
    };
    expect([wrongPassword.status, unknownEmail.status]).toEqual([401, 401]);
    expect(wrongPassword.body).toEqual(expected);
    expect(unknownEmail.body).toEqual(expected);
  });

  it.each([
    ['no body', undefined, ['email', 'password']],
    ['no email', { password }, ['email']],
    ['no password', { email: 'ada@example.com' }, ['password']],
    ['an empty password', { email: 'ada@example.com', password: '' }, ['password']],
    ['a non-string email', { email: ['ada@example.com'], password }, ['email']],
  ])('rejects a request with %s as a validation error', async (_case, body, fields) => {
    const response = await login(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.map((d: { field: string }) => d.field)).toEqual(fields);
  });

  it('rejects a body that is not valid JSON', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('MALFORMED_JSON');
  });
});
