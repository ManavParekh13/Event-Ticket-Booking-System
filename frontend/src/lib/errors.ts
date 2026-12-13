import { ApiError } from '../api/client';

/** Anything thrown by a request, as an ApiError the UI can display. */
export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, 'UNKNOWN_ERROR', 'Something went wrong. Please try again.');
}
