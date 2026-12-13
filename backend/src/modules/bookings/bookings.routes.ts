import { Router } from 'express';
import { authenticate } from '../../http/middleware/authenticate.js';
import { validateBody } from '../../http/middleware/validate.js';
import type { TokenService } from '../auth/token.js';
import { createBookingsController } from './bookings.controller.js';
import { bookTicketsSchema } from './bookings.schema.js';
import type { BookingsService } from './bookings.service.js';

/** Mounted at /api because booking lives under /events/:id while the rest is /bookings. */
export function createBookingsRouter(bookings: BookingsService, tokens: TokenService): Router {
  const controller = createBookingsController(bookings);
  const signedIn = authenticate(tokens);
  const router = Router();

  router.post('/events/:id/book', signedIn, validateBody(bookTicketsSchema), controller.book);
  router.get('/bookings/me', signedIn, controller.listMine);
  router.post('/bookings/:id/cancel', signedIn, controller.cancel);

  return router;
}
