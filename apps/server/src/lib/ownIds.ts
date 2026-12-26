import { AppError } from './AppError';

/**
 * An id a device sends for a row must be new, or this branch's own. Refuses another branch's, so
 * no save can reach into it.
 */
export function assertOwnIds(
  rows: { branchId: string }[],
  branchId: string,
): void {
  if (rows.some((row) => row.branchId !== branchId)) {
    throw idReused();
  }
}

export function idReused(): AppError {
  return new AppError(
    409,
    'request.id_reused',
    'This was already sent with different details. Start the change again.',
  );
}
