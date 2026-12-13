import type { RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';

// A field that was not sent at all gets a plain message instead of Zod's type description.
z.config({
  customError: (issue) =>
    issue.code === 'invalid_type' && issue.input === undefined
      ? 'This field is required'
      : undefined,
});

/** Turns Zod issues into `[{ field, message }]` for the VALIDATION_ERROR response. */
export function toValidationError(error: z.ZodError): AppError {
  const details = error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
  return new AppError(400, 'VALIDATION_ERROR', 'The request is invalid.', details);
}

/** Parses input with the schema or throws the API's 400 VALIDATION_ERROR. */
export function parseOrThrow<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw toValidationError(result.error);
  return result.data;
}

/** Validates and normalises the JSON body; handlers then receive the parsed value. */
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    // Express 5 leaves req.body undefined when no body was sent.
    req.body = parseOrThrow(schema, req.body ?? {});
    next();
  };
}
