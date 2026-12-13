import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../../src/modules/auth/password.js';

// The lowest bcrypt cost keeps tests fast; production uses the configured cost.
const rounds = 4;

describe('password hashing', () => {
  it('never returns the plain password', async () => {
    const hash = await hashPassword('correct horse battery', rounds);

    expect(hash).not.toContain('correct horse battery');
  });

  it('produces a bcrypt hash using the configured cost', async () => {
    const hash = await hashPassword('correct horse battery', rounds);

    expect(hash).toMatch(/^\$2b\$04\$/);
  });

  it('salts every hash, so equal passwords give different hashes', async () => {
    const [first, second] = await Promise.all([
      hashPassword('same password', rounds),
      hashPassword('same password', rounds),
    ]);

    expect(first).not.toBe(second);
  });

  it('verifies the matching password', async () => {
    const hash = await hashPassword('correct horse battery', rounds);

    expect(await verifyPassword('correct horse battery', hash)).toBe(true);
  });

  it('rejects a different password', async () => {
    const hash = await hashPassword('correct horse battery', rounds);

    expect(await verifyPassword('Correct horse battery', hash)).toBe(false);
  });
});
