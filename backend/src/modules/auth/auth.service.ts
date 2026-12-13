import type { PrismaClient } from '../../db/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/errors.js';
import type { RegisterInput } from './auth.schema.js';
import { hashPassword } from './password.js';

/** The only user fields that ever leave the API. */
const publicUserFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} as const;

export interface AuthServiceDependencies {
  prisma: PrismaClient;
  bcryptRounds: number;
}

export function createAuthService({ prisma, bcryptRounds }: AuthServiceDependencies) {
  return {
    async register({ name, email, password }: RegisterInput) {
      const passwordHash = await hashPassword(password, bcryptRounds);
      try {
        return await prisma.user.create({
          data: { name, email, passwordHash },
          select: publicUserFields,
        });
      } catch (error) {
        // The unique index decides, so two simultaneous sign-ups cannot both succeed.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'This email is already registered.');
        }
        throw error;
      }
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
