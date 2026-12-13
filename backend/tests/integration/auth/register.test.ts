import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { verifyPassword } from '../../../src/modules/auth/password.js';
import { buildTestApp } from '../../helpers/app.js';
import { useTestDatabase } from '../../helpers/database.js';

const prisma = useTestDatabase();
const app = buildTestApp(prisma);

const validRegistration = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  password: 'correct horse battery',
};

const register = (body: unknown) =>
  request(app)
    .post('/api/auth/register')
    .send(body as object);

describe('POST /api/auth/register', () => {
  it('creates a USER account and returns it without any password data', async () => {
    const response = await register(validRegistration);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String),
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        role: 'USER',
        createdAt: expect.any(String),
      },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/password|correct horse battery/i);
  });

  it('stores a bcrypt hash, never the plain password', async () => {
    await register(validRegistration);

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'ada@example.com' } });
    expect(stored.passwordHash).not.toBe(validRegistration.password);
    expect(await verifyPassword(validRegistration.password, stored.passwordHash)).toBe(true);
  });

  it('trims the name and stores the email trimmed and lower-cased', async () => {
    const response = await register({
      ...validRegistration,
      name: '  Ada  ',
      email: '  Ada@Example.COM ',
    });

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({ name: 'Ada', email: 'ada@example.com' });
  });

  it('ignores a role in the request, so nobody can register as an admin', async () => {
    const response = await register({ ...validRegistration, role: 'ADMIN' });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('USER');
  });

  it('rejects an email that is already registered, whatever its case', async () => {
    await register(validRegistration);

    const response = await register({ ...validRegistration, email: 'ADA@example.com' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'EMAIL_ALREADY_REGISTERED', message: expect.any(String) },
    });
    expect(await prisma.user.count()).toBe(1);
  });

  it.each([
    ['name is missing', { name: undefined }, 'name'],
    ['name is blank', { name: '   ' }, 'name'],
    ['email is missing', { email: undefined }, 'email'],
    ['email is not an email address', { email: 'ada-at-example' }, 'email'],
    ['password is shorter than 8 characters', { password: 'short12' }, 'password'],
    // bcrypt silently ignores bytes after the 72nd, so longer passwords are refused.
    ['password is longer than 72 bytes', { password: 'x'.repeat(73) }, 'password'],
    ['password is not a string', { password: 12345678 }, 'password'],
  ])('rejects the request when %s', async (_case, change, field) => {
    const response = await register({ ...validRegistration, ...change });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field })]),
    );
    expect(await prisma.user.count()).toBe(0);
  });

  it('says plainly which fields are missing', async () => {
    const response = await register({ email: 'ada@example.com' });

    expect(response.body.error.details).toEqual([
      { field: 'name', message: 'This field is required' },
      { field: 'password', message: 'This field is required' },
    ]);
  });

  it('rejects a body that is not valid JSON', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name": "Ada",');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('MALFORMED_JSON');
  });
});
