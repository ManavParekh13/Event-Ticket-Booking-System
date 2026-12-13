/**
 * An error the API reports to the client as `{ error: { code, message, details? } }`
 * with the given HTTP status. Anything else becomes a generic 500.
 */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
