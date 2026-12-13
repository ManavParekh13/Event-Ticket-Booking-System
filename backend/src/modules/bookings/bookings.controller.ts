import type { RequestHandler } from 'express';
import type { BookingsService } from './bookings.service.js';

export function createBookingsController(bookings: BookingsService) {
  const book: RequestHandler<{ id: string }> = async (req, res) => {
    const booking = await bookings.book({
      userId: req.auth!.userId,
      eventId: req.params.id,
      tickets: req.body.tickets,
    });
    res.status(201).json({ booking });
  };

  return { book };
}
