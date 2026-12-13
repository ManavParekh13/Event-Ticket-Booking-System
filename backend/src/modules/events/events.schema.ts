import { z } from 'zod';
import { EventCategory } from '../../generated/prisma/enums.js';

/** Upper bound for an event's available seats (keeps seat and total-price arithmetic in range). */
export const MAX_SEATS = 1_000_000;

const text = (max: number) => z.string().trim().min(1, 'This field is required').max(max);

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
    .datetime({
      offset: true,
      // undefined defers to the global "This field is required" message for a missing field.
      error: (issue) =>
        issue.input === undefined ? undefined : 'Use an ISO 8601 date-time with a time zone',
    })
    .transform((value) => new Date(value)),
  ticketPrice: z
    .number()
    .min(0, 'Price cannot be negative')
    .max(1_000_000)
    .refine(hasAtMostTwoDecimals, 'Price can have at most 2 decimal places'),
  seatsAvailable: z.number().int('Seats must be a whole number').min(0).max(MAX_SEATS),
};

export const createEventSchema = z.object(eventFields);
export type CreateEventInput = z.infer<typeof createEventSchema>;

/** Blank form fields arrive as empty strings; treat them as "no filter". */
const optionalParam = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const dateTimeParam = z.iso
  .datetime({ offset: true, message: 'Use an ISO 8601 date-time with a time zone' })
  .transform((value) => new Date(value));

const priceParam = z.coerce.number('Price must be a number').min(0, 'Price cannot be negative');

// Strict: a misspelt filter is an error, not a silent "match everything".
export const searchEventsSchema = z
  .strictObject({
    name: optionalParam(z.string().trim().max(200)),
    venue: optionalParam(z.string().trim().max(200)),
    category: optionalParam(eventFields.category),
    from: optionalParam(dateTimeParam),
    to: optionalParam(dateTimeParam),
    minPrice: optionalParam(priceParam),
    maxPrice: optionalParam(priceParam),
  })
  .refine((f) => f.minPrice === undefined || f.maxPrice === undefined || f.minPrice <= f.maxPrice, {
    path: ['minPrice'],
    message: 'Minimum price cannot be above the maximum price',
  })
  .refine((f) => !f.from || !f.to || f.from <= f.to, {
    path: ['from'],
    message: 'The date range must end after it starts',
  });

export type SearchEventsFilters = z.infer<typeof searchEventsSchema>;

export const updateEventSchema = z
  .object({
    code: eventFields.code.optional(),
    name: eventFields.name.optional(),
    venue: eventFields.venue.optional(),
    category: eventFields.category.optional(),
    startsAt: eventFields.startsAt.optional(),
    ticketPrice: eventFields.ticketPrice.optional(),
    // Seats move only through add-seats, bookings and cancellations, keeping them consistent.
    seatsAvailable: z.never('Seats cannot be changed here; use add-seats instead').optional(),
  })
  .refine((fields) => Object.values(fields).some((value) => value !== undefined), {
    message: 'Provide at least one field to update',
  });

export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const addSeatsSchema = z.object({
  seats: z
    .number()
    .int('Seats must be a whole number')
    .min(1, 'Add at least 1 seat')
    .max(MAX_SEATS),
});
