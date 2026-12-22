import type { TPermission } from '@savora/shared';
import type { RequestHandler } from 'express';

import { AppError } from './AppError';

/**
 * Needs a signed-in person (run `authenticateStaff` first) who has every one of these permissions.
 * The permissions come from the sign-in token, so a change to a role applies at the next sign-in.
 */
export function requirePermission(...needed: TPermission[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.staff) {
      throw new AppError(401, 'auth.unauthorized', 'Please sign in.');
    }

    const granted = new Set(req.staff.permissions);

    if (!needed.every((permission) => granted.has(permission))) {
      throw new AppError(
        403,
        'auth.forbidden',
        'You are not allowed to do this.',
      );
    }

    next();
  };
}
