import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../http/middleware/validate.js';
import { createAuthController } from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schema.js';
import type { AuthService } from './auth.service.js';

/** Window for counting login and registration attempts per client IP. */
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export function createAuthRouter(auth: AuthService, attemptsPerWindow: number): Router {
  const controller = createAuthController(auth);
  const router = Router();

  // Slows password guessing; in-memory, so the count is per server instance.
  router.use(
    rateLimit({
      windowMs: RATE_LIMIT_WINDOW_MS,
      limit: attemptsPerWindow,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) =>
        next(new AppError(429, 'TOO_MANY_REQUESTS', 'Too many attempts. Please try again later.')),
    }),
  );

  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);

  return router;
}
