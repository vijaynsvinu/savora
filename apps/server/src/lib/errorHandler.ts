import { buildErrorBody, type TApiErrorBody } from '@savora/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

import { AppError } from './AppError';
import { logger } from './logger';

interface IErrorResponse {
  statusCode: number;
  body: TApiErrorBody;
}

// A rejected promise can carry nothing at all (`throw null`), so read a field only from an object
function readField(error: unknown, field: string): unknown {
  return typeof error === 'object' && error !== null
    ? (error as Record<string, unknown>)[field]
    : undefined;
}

function toErrorResponse(error: unknown): IErrorResponse {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      body: buildErrorBody(error.code, error.message, error.details),
    };
  }

  if (error instanceof ZodError) {
    const message = error.issues
      .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
      .join('; ');

    return {
      statusCode: 400,
      body: buildErrorBody('validation.failed', message),
    };
  }

  // express.json() throws this for a body that is not valid JSON
  if (readField(error, 'type') === 'entity.parse.failed') {
    return {
      statusCode: 400,
      body: buildErrorBody(
        'validation.failed',
        'The request body is not valid JSON.',
      ),
    };
  }

  // The body reader refused the request: too big, wrong encoding. That is the sender's problem.
  const status = readField(error, 'status');

  if (typeof status === 'number' && status >= 400 && status < 500) {
    return {
      statusCode: status,
      body: buildErrorBody(
        'validation.failed',
        'The request could not be read.',
      ),
    };
  }

  // A bug or a broken dependency. The client gets nothing it could use.
  return {
    statusCode: 500,
    body: buildErrorBody('server.internal', 'Something went wrong.'),
  };
}

/** The one place every error ends up. Always answers `{ error: { code, message } }`. */
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);

    return;
  }

  const { statusCode, body } = toErrorResponse(error);

  if (statusCode >= 500) {
    // Without the query, which can hold a phone number
    logger.error(`${req.method} ${req.baseUrl}${req.path} failed`, error);
  }

  res.status(statusCode).json(body);
};

/** For a path no route answered. */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'request.not_found', 'We could not find that.'));
};
