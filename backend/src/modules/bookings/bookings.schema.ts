import { z } from 'zod';

export const bookTicketsSchema = z.object({
  tickets: z
    .number('Tickets must be a number')
    .int('Tickets must be a whole number')
    .min(1, 'Book at least 1 ticket')
    .max(1_000_000),
});
