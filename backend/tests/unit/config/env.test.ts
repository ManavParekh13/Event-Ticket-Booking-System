import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../../src/config/env.js';

const required = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'a-secret-of-at-least-thirty-two-characters',
};

describe('loadEnv', () => {
  it('applies defaults for optional settings', () => {
    expect(loadEnv(required)).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      DATABASE_URL: required.DATABASE_URL,
      JWT_SECRET: required.JWT_SECRET,
      JWT_EXPIRES_IN_SECONDS: 3600,
      BCRYPT_ROUNDS: 12,
      TRUST_PROXY: 0,
      CORS_ORIGINS: [],
    });
  });

  it('reads the proxy hop count and a comma-separated list of allowed browser origins', () => {
    const env = loadEnv({
      ...required,
      TRUST_PROXY: '1',
      CORS_ORIGINS: 'https://tickets.example.com, https://preview.example.com/',
    });

    expect(env.TRUST_PROXY).toBe(1);
    expect(env.CORS_ORIGINS).toEqual([
      'https://tickets.example.com',
      'https://preview.example.com',
    ]);
  });

  it('rejects an allowed origin that is not a URL', () => {
    expect(() => loadEnv({ ...required, CORS_ORIGINS: 'tickets.example.com' })).toThrow(
      /CORS_ORIGINS/,
    );
  });

  it('parses numbers from their string form', () => {
    const env = loadEnv({
      ...required,
      PORT: '8080',
      JWT_EXPIRES_IN_SECONDS: '900',
      BCRYPT_ROUNDS: '10',
    });

    expect([env.PORT, env.JWT_EXPIRES_IN_SECONDS, env.BCRYPT_ROUNDS]).toEqual([8080, 900, 10]);
  });

  it.each(['DATABASE_URL', 'JWT_SECRET'])('fails fast naming %s when it is missing', (name) => {
    const env: Record<string, string> = { ...required };
    delete env[name];

    expect(() => loadEnv(env)).toThrow(new RegExp(name));
  });

  it('rejects a JWT secret shorter than 32 characters, which could be brute-forced', () => {
    expect(() => loadEnv({ ...required, JWT_SECRET: 'too-short' })).toThrow(/JWT_SECRET/);
  });

  it('rejects a bcrypt cost below 10 outside tests', () => {
    expect(() => loadEnv({ ...required, BCRYPT_ROUNDS: '4' })).toThrow(/BCRYPT_ROUNDS/);
  });

  it('allows a low bcrypt cost in the test environment to keep tests fast', () => {
    expect(loadEnv({ ...required, NODE_ENV: 'test', BCRYPT_ROUNDS: '4' }).BCRYPT_ROUNDS).toBe(4);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => loadEnv({ ...required, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});
