import type { IStaffContext } from '@savora/shared';
import type { RequestHandler } from 'express';

import { AppError } from './AppError';
import { verifyStaffToken } from './jwt';

declare global {
  // Express documents this namespace as the way to add a field to the request
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Who is signed in. Set by `authenticateStaff`, read from the token and never from the body. */
      staff?: IStaffContext;
    }
  }
}

/** Needs `Authorization: Bearer <token>` from a PIN or password sign-in. */
export function createAuthenticateStaff(secret: string): RequestHandler {
  return async (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';

    if (!token) throw new AppError(401, 'auth.unauthorized', 'Please sign in.');

    req.staff = await verifyStaffToken(secret, token);
    next();
  };
}
