import type { PrismaClient } from '../../db/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/errors.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import { hashPassword, verifyPassword } from './password.js';
import type { TokenService } from './token.js';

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
  tokens: TokenService;
  bcryptRounds: number;
}

export function createAuthService({ prisma, tokens, bcryptRounds }: AuthServiceDependencies) {
  // Compared against when the email is unknown, so both failure paths take bcrypt time.
  const dummyHash = hashPassword('timing-equaliser', bcryptRounds);
  const invalidCredentials = () =>
    new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');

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

    async login({ email, password }: LoginInput) {
      const user = await prisma.user.findUnique({ where: { email } });
      const passwordMatches = await verifyPassword(
        password,
        user?.passwordHash ?? (await dummyHash),
      );
      if (!user || !passwordMatches) throw invalidCredentials();

      const { passwordHash, ...publicUser } = user; // never send the hash
      return { token: tokens.issue(user), user: publicUser };
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
