import { Prisma } from '../generated/prisma/client.js';

/** True when a write failed on a unique index (e.g. duplicate email or event code). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
