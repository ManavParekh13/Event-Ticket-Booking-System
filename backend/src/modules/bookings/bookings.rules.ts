import type { BookingStatus } from '../../generated/prisma/enums.js';

/** A booking can be cancelled while it is confirmed and its event has not started. */
export function isCancellable(status: BookingStatus, eventStartsAt: Date, now: Date): boolean {
  return status === 'CONFIRMED' && eventStartsAt.getTime() > now.getTime();
}
