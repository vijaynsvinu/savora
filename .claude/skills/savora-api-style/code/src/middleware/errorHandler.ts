import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';

// The one place an error becomes a response. Mount it LAST in app.ts.
export const errorHandler = (
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({ message: error.message, data: null });
    return;
  }

  if (error instanceof ZodError) {
    const fieldMessages = error.issues.map(
      (issue) => `${issue.path.join('.')}: ${issue.message}`,
    );

    res.status(400).json({ message: fieldMessages.join(', '), data: null });
    return;
  }

  // Unexpected: log the real error, tell the client nothing about it
  console.error('Unhandled error', error);

  res.status(500).json({ message: 'Something went wrong.', data: null });
};
