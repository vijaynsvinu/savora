import type { TPermission } from '@savora/shared';
import type { RequestHandler } from 'express';

import { AppError } from './AppError';
import { getSignedInStaff } from './auth';

/**
 * Needs a signed-in person (run `requireStaff` first) who has every one of these permissions.
 * `requireStaff` reads the permissions from the database on every request, so a change to a role
 * applies at once.
 */
export function requirePermission(...needed: TPermission[]): RequestHandler {
  return (req, _res, next) => {
    const granted = new Set(getSignedInStaff(req).permissions);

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

/** Needs at least one of these permissions: for something several jobs have to read. */
export function requireAnyPermission(...wanted: TPermission[]): RequestHandler {
  return (req, _res, next) => {
    const granted = new Set(getSignedInStaff(req).permissions);

    if (!wanted.some((permission) => granted.has(permission))) {
      throw new AppError(
        403,
        'auth.forbidden',
        'You are not allowed to do this.',
      );
    }

    next();
  };
}
