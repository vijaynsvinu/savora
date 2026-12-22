// An error the client caused or should know about. The error handler sends its
// message and status code. Anything that is not an AppError becomes a generic 500.

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
