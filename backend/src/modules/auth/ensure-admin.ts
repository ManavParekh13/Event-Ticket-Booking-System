import type { PrismaClient } from '../../db/prisma.js';
import { registerSchema, type RegisterInput } from './auth.schema.js';
import { hashPassword } from './password.js';

/**
 * Creates the admin account, or promotes an existing user with that email to ADMIN.
 * Idempotent, so the seed can run on every deploy. Uses the registration rules,
 * so an admin can never have a weaker password than a normal user.
 */
export async function ensureAdmin(
  prisma: PrismaClient,
  details: RegisterInput,
  bcryptRounds: number,
): Promise<void> {
  const { name, email, password } = registerSchema.parse(details);
  const passwordHash = await hashPassword(password, bcryptRounds);

  await prisma.user.upsert({
    where: { email },
    // Existing account: change only the role, never silently replace their password.
    update: { role: 'ADMIN' },
    create: { name, email, passwordHash, role: 'ADMIN' },
  });
}
