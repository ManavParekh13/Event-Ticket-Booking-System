import type { TicketEvent } from '../api/types';

/**
 * Why the Book button is disabled, if it is. A hint for the UI only: the server applies
 * the same rules (and more, such as seats taken by others meanwhile) when booking.
 */
export function bookingBlockedReason(event: TicketEvent, now = new Date()): string | null {
  if (new Date(event.startsAt).getTime() <= now.getTime()) return 'Already started';
  if (event.seatsAvailable === 0) return 'Sold out';
  return null;
}
