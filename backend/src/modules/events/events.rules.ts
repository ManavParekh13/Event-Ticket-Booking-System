import { AppError } from '../../lib/errors.js';

/** New or rescheduled events must lie in the future; "now" counts as already started. */
export function assertStartsInFuture(startsAt: Date, now: Date): void {
  if (startsAt.getTime() <= now.getTime()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'The request is invalid.', [
      { field: 'startsAt', message: 'The event must start in the future.' },
    ]);
  }
}
