import { describe, expect, it } from 'vitest';
import { ensureAdmin } from '../../../src/modules/auth/ensure-admin.js';
import { hashPassword, verifyPassword } from '../../../src/modules/auth/password.js';
import { useTestDatabase } from '../../helpers/database.js';
import { createUser } from '../../helpers/fixtures.js';

const prisma = useTestDatabase();
const admin = { name: 'Site Admin', email: 'Admin@Example.com ', password: 'admin password 1' };
const rounds = 4;

describe('ensureAdmin (used by the database seed)', () => {
  it('creates an ADMIN with a hashed password and normalised email', async () => {
    await ensureAdmin(prisma, admin, rounds);

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@example.com' } });
    expect(stored).toMatchObject({ name: 'Site Admin', role: 'ADMIN' });
    expect(await verifyPassword(admin.password, stored.passwordHash)).toBe(true);
  });

  it('can run again without creating a second account', async () => {
    await ensureAdmin(prisma, admin, rounds);
    await ensureAdmin(prisma, admin, rounds);

    expect(await prisma.user.count()).toBe(1);
  });

  it('promotes an existing user to ADMIN without changing their password', async () => {
    const existingHash = await hashPassword('their own password', rounds);
    await createUser(prisma, { email: 'admin@example.com', passwordHash: existingHash });

    await ensureAdmin(prisma, admin, rounds);

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@example.com' } });
    expect(stored.role).toBe('ADMIN');
    expect(stored.passwordHash).toBe(existingHash);
  });

  it('refuses invalid admin details instead of creating a weak account', async () => {
    await expect(ensureAdmin(prisma, { ...admin, password: 'short' }, rounds)).rejects.toThrow(
      /password/i,
    );
    expect(await prisma.user.count()).toBe(0);
  });
});
