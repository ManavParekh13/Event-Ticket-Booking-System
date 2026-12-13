import type { RequestHandler } from 'express';
import { parseOrThrow } from '../../http/middleware/validate.js';
import { searchEventsSchema } from './events.schema.js';
import type { EventsService } from './events.service.js';

export function createEventsController(events: EventsService) {
  const create: RequestHandler = async (req, res) => {
    res.status(201).json({ event: await events.create(req.body) });
  };

  const list: RequestHandler = async (_req, res) => {
    res.json({ events: await events.listUpcoming() });
  };

  const search: RequestHandler = async (req, res) => {
    res.json({ events: await events.search(parseOrThrow(searchEventsSchema, req.query)) });
  };

  const update: RequestHandler<{ id: string }> = async (req, res) => {
    res.json({ event: await events.update(req.params.id, req.body) });
  };

  const remove: RequestHandler<{ id: string }> = async (req, res) => {
    await events.remove(req.params.id);
    res.status(204).end();
  };

  const addSeats: RequestHandler<{ id: string }> = async (req, res) => {
    res.json({ event: await events.addSeats(req.params.id, req.body.seats) });
  };

  return { create, list, search, update, remove, addSeats };
}
