import { Prisma } from '../generated/prisma/client.js';

const hasCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/** A write failed on a unique index (e.g. duplicate email or event code). */
export const isUniqueViolation = (error: unknown) => hasCode(error, 'P2002');

/** A delete failed because other rows still reference the row (ON DELETE RESTRICT). */
export const isForeignKeyViolation = (error: unknown) => hasCode(error, 'P2003');

/** An update or delete found no row with the given id. */
export const isRecordNotFound = (error: unknown) => hasCode(error, 'P2025');
