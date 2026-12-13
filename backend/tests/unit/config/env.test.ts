import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../../src/config/env.js';

const validDatabaseUrl = 'postgresql://user:pass@localhost:5432/db';

describe('loadEnv', () => {
  it('applies defaults for optional settings', () => {
    const env = loadEnv({ DATABASE_URL: validDatabaseUrl });

    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      DATABASE_URL: validDatabaseUrl,
    });
  });

  it('parses PORT from its string form', () => {
    expect(loadEnv({ DATABASE_URL: validDatabaseUrl, PORT: '8080' }).PORT).toBe(8080);
  });

  it('fails fast with the variable name when DATABASE_URL is missing', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => loadEnv({ DATABASE_URL: validDatabaseUrl, NODE_ENV: 'staging' })).toThrow(
      /NODE_ENV/,
    );
  });
});
