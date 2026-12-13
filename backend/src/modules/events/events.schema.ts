import { z } from 'zod';
import { EventCategory } from '../../generated/prisma/enums.js';

const text = (max: number) => z.string().trim().min(1, 'Required').max(max);

// True when the number has at most two decimal places (tolerates binary float noise).
const hasAtMostTwoDecimals = (value: number) =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

export const eventFields = {
  code: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(
      z
        .string()
        .regex(/^[A-Z0-9][A-Z0-9-]{0,29}$/, 'Use 1-30 letters, digits or hyphens, e.g. ROCK-2027'),
    ),
  name: text(200),
  venue: text(200),
  category: z.string().trim().toUpperCase().pipe(z.enum(EventCategory)),
  startsAt: z.iso
    .datetime({ offset: true, message: 'Use an ISO 8601 date-time with a time zone' })
    .transform((value) => new Date(value)),
  ticketPrice: z
    .number()
    .min(0, 'Price cannot be negative')
    .max(1_000_000)
    .refine(hasAtMostTwoDecimals, 'Price can have at most 2 decimal places'),
  seatsAvailable: z.number().int('Seats must be a whole number').min(0).max(1_000_000),
};

export const createEventSchema = z.object(eventFields);
export type CreateEventInput = z.infer<typeof createEventSchema>;
