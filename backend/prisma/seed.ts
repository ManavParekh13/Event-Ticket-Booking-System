/**
 * `npx prisma db seed`: creates (or promotes) the admin account from ADMIN_* variables.
 * This is the only way an ADMIN is created; public registration always creates USERs.
 */
import { createPrismaClient } from '../src/db/prisma.js';
import { ensureAdmin } from '../src/modules/auth/ensure-admin.js';

try {
  process.loadEnvFile();
} catch {
  // no .env file: rely on the process environment
}

const { DATABASE_URL, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD, BCRYPT_ROUNDS } = process.env;
if (!DATABASE_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error('Set DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD to seed the admin account.');
}

const prisma = createPrismaClient(DATABASE_URL);
try {
  await ensureAdmin(
    prisma,
    { name: ADMIN_NAME || 'Administrator', email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    Number(BCRYPT_ROUNDS ?? 12),
  );
  console.log(`Admin account ready: ${ADMIN_EMAIL.trim().toLowerCase()}`);
} finally {
  await prisma.$disconnect();
}
