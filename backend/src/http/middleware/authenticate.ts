import type { RequestHandler } from 'express';
import type { Role } from '../../generated/prisma/enums.js';
import { AppError } from '../../lib/errors.js';
import type { AuthContext, TokenService } from '../../modules/auth/token.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express types are augmented via this namespace
  namespace Express {
    interface Request {
      /** Set by `authenticate` for requests carrying a valid token. */
      auth?: AuthContext;
    }
  }
}

/** Requires a valid `Authorization: Bearer <token>` header and records who is calling. */
export function authenticate(tokens: TokenService): RequestHandler {
  return (req, _res, next) => {
    const header = req.get('authorization');
    if (!header) {
      throw new AppError(401, 'AUTH_REQUIRED', 'Please log in to continue.');
    }

    const [scheme, token, ...rest] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token.');
    }

    req.auth = tokens.verify(token);
    next();
  };
}

/** Allows only callers with the given role. Must run after `authenticate`. */
export function requireRole(role: Role): RequestHandler {
  return (req, _res, next) => {
    if (req.auth?.role !== role) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to do this.');
    }
    next();
  };
}
