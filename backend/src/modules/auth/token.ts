import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { Clock } from '../../lib/clock.js';
import { AppError } from '../../lib/errors.js';
import { Role } from '../../generated/prisma/enums.js';

/** Who is making the request, as proven by their token. */
export interface AuthContext {
  userId: string;
  role: Role;
}

export interface TokenService {
  issue(user: { id: string; role: Role }): string;
  verify(token: string): AuthContext;
}

export interface TokenServiceOptions {
  secret: string;
  expiresInSeconds: number;
  clock: Clock;
}

// A valid signature is not enough: the claims must also be ones this API issues.
const claimsSchema = z.object({ sub: z.string().min(1), role: z.enum(Role) });

const invalidToken = () => new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token.');

export function createTokenService({
  secret,
  expiresInSeconds,
  clock,
}: TokenServiceOptions): TokenService {
  const nowInSeconds = () => Math.floor(clock().getTime() / 1000);

  return {
    issue(user) {
      return jwt.sign({ role: user.role, iat: nowInSeconds() }, secret, {
        algorithm: 'HS256',
        subject: user.id,
        expiresIn: expiresInSeconds,
      });
    },

    verify(token) {
      let payload: unknown;
      try {
        // Pinning the algorithm blocks "alg: none" and algorithm-confusion tokens.
        payload = jwt.verify(token, secret, {
          algorithms: ['HS256'],
          clockTimestamp: nowInSeconds(),
        });
      } catch (error) {
        if (error instanceof jwt.TokenExpiredError) {
          throw new AppError(
            401,
            'TOKEN_EXPIRED',
            'Your session has expired. Please log in again.',
          );
        }
        throw invalidToken();
      }

      const claims = claimsSchema.safeParse(payload);
      if (!claims.success) throw invalidToken();
      return { userId: claims.data.sub, role: claims.data.role };
    },
  };
}
