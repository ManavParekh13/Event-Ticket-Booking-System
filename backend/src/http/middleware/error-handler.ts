import type { ErrorRequestHandler } from 'express';
import { AppError } from '../../lib/errors.js';

/** Single place that turns errors into the API's JSON error shape. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      },
    });
    return;
  }

  // express.json() marks bodies it cannot parse with this type.
  if (error?.type === 'entity.parse.failed') {
    res.status(400).json({
      error: { code: 'MALFORMED_JSON', message: 'The request body is not valid JSON.' },
    });
    return;
  }

  // Unexpected: log for operators, reveal nothing internal to the client.
  console.error(error);
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
  });
};
