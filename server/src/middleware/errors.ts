import type { ErrorCode, ErrorResponse } from '@gurihel/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION_FAILED: 422,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  SESSION_EXPIRED: 401,
  ACCOUNT_SUSPENDED: 403,
  MFA_CODE_INVALID: 401,
  MFA_SETUP_REQUIRED: 403,
  REAUTH_REQUIRED: 403,
  CSRF_FAILED: 403,
  TOKEN_INVALID: 400,
  WEAK_PASSWORD: 422,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  PROVIDER_UNAVAILABLE: 503,
  INTERNAL: 500,
};

/** An expected failure. Its message is shown to the caller, so keep it safe. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string[]>,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound: RequestHandler = () => {
  throw new AppError('NOT_FOUND', 'This resource does not exist.');
};

function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    const fields: Record<string, string[]> = {};
    for (const issue of error.issues) {
      (fields[issue.path.join('.') || '_'] ??= []).push(issue.message);
    }
    return new AppError('VALIDATION_FAILED', 'Some fields are not valid.', fields);
  }
  // Errors raised by Express itself and its body parser carry a 4xx status.
  if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
    if (error.status === 413) return new AppError('PAYLOAD_TOO_LARGE', 'The request is too large.');
    if (error.status >= 400 && error.status < 500) {
      return new AppError('BAD_REQUEST', 'The request could not be read.');
    }
  }
  return undefined;
}

// Express recognises an error handler by its four parameters.
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const known = toAppError(error);
  if (!known) req.log.error({ err: error }, 'unhandled error');

  const failure = known ?? new AppError('INTERNAL', 'Something went wrong. Please try again.');
  const body: ErrorResponse = {
    error: {
      code: failure.code,
      message: failure.message,
      ...(failure.fields && { fields: failure.fields }),
    },
    requestId: typeof req.id === 'string' ? req.id : 'unknown',
  };
  if (failure.retryAfterSeconds) res.set('Retry-After', String(failure.retryAfterSeconds));
  res.status(STATUS[failure.code]).set('Cache-Control', 'no-store').json(body);
};
