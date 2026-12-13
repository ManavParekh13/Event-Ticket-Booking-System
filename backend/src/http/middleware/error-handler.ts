import type { ErrorRequestHandler } from 'express';
import { AppError } from '../../lib/errors.js';

const bodyParserErrors: Record<string, { code: string; message: string }> = {
  'entity.parse.failed': { code: 'MALFORMED_JSON', message: 'The request body is not valid JSON.' },
  'entity.too.large': { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' },
};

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

  // express.json() rejects bad bodies with a client-error status and a `type`.
  if (typeof error?.type === 'string' && error.status >= 400 && error.status < 500) {
    const known = bodyParserErrors[error.type];
    res.status(error.status).json({
      error: known ?? { code: 'INVALID_REQUEST_BODY', message: 'The request body cannot be read.' },
    });
    return;
  }

  // Unexpected: log for operators, reveal nothing internal to the client.
  console.error(error);
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
  });
};
