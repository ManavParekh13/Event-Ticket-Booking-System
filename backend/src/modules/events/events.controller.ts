import type { RequestHandler } from 'express';
import type { EventsService } from './events.service.js';

export function createEventsController(events: EventsService) {
  const create: RequestHandler = async (req, res) => {
    res.status(201).json({ event: await events.create(req.body) });
  };

  const list: RequestHandler = async (_req, res) => {
    res.json({ events: await events.listUpcoming() });
  };

  return { create, list };
}
