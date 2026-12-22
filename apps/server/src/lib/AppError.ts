import type { TErrorCode } from '@savora/shared';

/**
 * A problem we expected, like "bill not found" or "wrong PIN".
 * Services throw it, and `errorHandler` turns it into the answer.
 * Anything else that is thrown is a bug and becomes a 500.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: TErrorCode,
    message: string,
    /** Extra facts sent to the screen with the error, like the current value after a 409. */
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
