import { Router } from 'express';
import { authenticate, requireRole } from '../../http/middleware/authenticate.js';
import { validateBody } from '../../http/middleware/validate.js';
import type { TokenService } from '../auth/token.js';
import { createEventsController } from './events.controller.js';
import { addSeatsSchema, createEventSchema, updateEventSchema } from './events.schema.js';
import type { EventsService } from './events.service.js';

/** Every event endpoint needs a signed-in user; changes need an admin. */
export function createEventsRouter(events: EventsService, tokens: TokenService): Router {
  const controller = createEventsController(events);
  const admin = requireRole('ADMIN');
  const router = Router();

  router.use(authenticate(tokens));
  router.get('/', controller.list);
  router.get('/search', controller.search);
  router.post('/', admin, validateBody(createEventSchema), controller.create);
  router.put('/:id', admin, validateBody(updateEventSchema), controller.update);
  router.delete('/:id', admin, controller.remove);
  router.post('/:id/add-seats', admin, validateBody(addSeatsSchema), controller.addSeats);

  return router;
}
