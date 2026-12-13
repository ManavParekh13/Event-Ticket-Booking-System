import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { createTokenService } from '../../../src/modules/auth/token.js';

const secret = 'test-secret-that-is-at-least-32-characters-long';
const issuedAt = new Date('2027-01-01T12:00:00Z');
const user = { id: '7b0c0d4e-1b7a-4f5e-9a51-3f1f1f1f1f1f', role: 'USER' as const };

function tokenServiceAt(now: () => Date, options: { secret?: string } = {}) {
  return createTokenService({
    secret: options.secret ?? secret,
    expiresInSeconds: 3600,
    clock: now,
  });
}

const at = (date: Date) => () => date;
const secondsAfterIssue = (seconds: number) => new Date(issuedAt.getTime() + seconds * 1000);

function base64url(value: object) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

describe('token service', () => {
  it('issues a token that verifies back to the user id and role', () => {
    const tokens = tokenServiceAt(at(issuedAt));

    expect(tokens.verify(tokens.issue(user))).toEqual({ userId: user.id, role: 'USER' });
  });

  it('carries the ADMIN role for admins', () => {
    const tokens = tokenServiceAt(at(issuedAt));

    expect(tokens.verify(tokens.issue({ ...user, role: 'ADMIN' })).role).toBe('ADMIN');
  });

  it('accepts a token until the moment it expires', () => {
    const token = tokenServiceAt(at(issuedAt)).issue(user);

    expect(tokenServiceAt(at(secondsAfterIssue(3599))).verify(token).userId).toBe(user.id);
  });

  it('rejects an expired token as TOKEN_EXPIRED', () => {
    const token = tokenServiceAt(at(issuedAt)).issue(user);

    expect(() => tokenServiceAt(at(secondsAfterIssue(3600))).verify(token)).toThrow(
      expect.objectContaining({ status: 401, code: 'TOKEN_EXPIRED' }),
    );
  });

  it('rejects a token signed with a different secret', () => {
    const forged = tokenServiceAt(at(issuedAt), {
      secret: 'another-secret-that-is-at-least-32-characters',
    }).issue(user);

    expect(() => tokenServiceAt(at(issuedAt)).verify(forged)).toThrow(
      expect.objectContaining({ status: 401, code: 'INVALID_TOKEN' }),
    );
  });

  it('rejects a token whose payload was edited to claim the ADMIN role', () => {
    const tokens = tokenServiceAt(at(issuedAt));
    const [header, payload, signature] = tokens.issue(user).split('.');
    const claims = JSON.parse(Buffer.from(payload!, 'base64url').toString());
    const tampered = [header, base64url({ ...claims, role: 'ADMIN' }), signature].join('.');

    expect(() => tokens.verify(tampered)).toThrow(
      expect.objectContaining({ code: 'INVALID_TOKEN' }),
    );
  });

  it('rejects an unsigned token (alg "none")', () => {
    const iat = Math.floor(issuedAt.getTime() / 1000);
    const unsigned = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: user.id, role: 'ADMIN', iat, exp: iat + 60 })}.`;

    expect(() => tokenServiceAt(at(issuedAt)).verify(unsigned)).toThrow(
      expect.objectContaining({ code: 'INVALID_TOKEN' }),
    );
  });

  it.each(['', 'not-a-jwt', 'a.b.c'])('rejects malformed token %j', (malformed) => {
    expect(() => tokenServiceAt(at(issuedAt)).verify(malformed)).toThrow(
      expect.objectContaining({ code: 'INVALID_TOKEN' }),
    );
  });

  it.each([
    ['no subject', { role: 'USER' }],
    ['an unknown role', { sub: user.id, role: 'SUPERUSER' }],
  ])('rejects a correctly signed token with %s', (_label, claims) => {
    const iat = Math.floor(issuedAt.getTime() / 1000);
    const token = jwt.sign({ ...claims, iat }, secret, { algorithm: 'HS256', expiresIn: 3600 });

    expect(() => tokenServiceAt(at(issuedAt)).verify(token)).toThrow(
      expect.objectContaining({ code: 'INVALID_TOKEN' }),
    );
  });
});
