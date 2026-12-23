import { isPermission, type IStaffContext } from '@savora/shared';
import type { Request, RequestHandler } from 'express';

import { AppError } from './AppError';
import type { TDb } from './db';
import { verifyStaffToken } from './jwt';

declare global {
  // Express documents this namespace as the way to add a field to the request
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Who is signed in, with their role and permissions as they are in the database now. Set by `requireStaff`, never from the body. */
      staff?: IStaffContext;
    }
  }
}

/**
 * Needs `Authorization: Bearer <token>` from a PIN or password sign-in. The token is checked, and
 * then the database, so an early cut-off works: a person made inactive or removed, or the device
 * they signed in on being blocked, stops working at once instead of when the 12 hours end.
 * The role and permissions are read from the database on every request too, so taking a permission
 * away, or moving a person to another role, works at once as well. Only who signed in, and on which
 * device, comes from the token.
 */
export function createAuthenticateStaff(
  db: TDb,
  secret: string,
): RequestHandler {
  return async (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';

    if (!token) throw new AppError(401, 'auth.unauthorized', 'Please sign in.');

    const context = await verifyStaffToken(secret, token);

    const staff = await db.staff.findFirst({
      where: {
        id: context.staffId,
        deletedAt: null,
        status: 'active',
        role: { deletedAt: null },
      },
      select: {
        branchId: true,
        roleId: true,
        role: {
          select: {
            permissions: {
              where: { deletedAt: null },
              select: { permission: true },
            },
          },
        },
      },
    });

    if (staff?.branchId !== context.branchId) {
      throw new AppError(401, 'auth.unauthorized', 'Please sign in.');
    }

    if (context.deviceId) {
      const device = await db.device.findFirst({
        where: {
          id: context.deviceId,
          branchId: context.branchId,
          deletedAt: null,
          status: 'approved',
        },
        select: { id: true },
      });

      if (!device) {
        throw new AppError(
          403,
          'device.not_approved',
          'This device is not approved.',
        );
      }
    }

    req.staff = {
      ...context,
      roleId: staff.roleId,
      permissions: staff.role.permissions
        .map((row) => row.permission)
        .filter(isPermission)
        .sort(),
    };
    next();
  };
}

/**
 * The signed-in person of a request. Use it in a route instead of `req.staff!`: when a route forgot
 * `requireStaff`, this answers 401 instead of crashing with a 500.
 */
export function getSignedInStaff(req: Request): IStaffContext {
  if (!req.staff)
    throw new AppError(401, 'auth.unauthorized', 'Please sign in.');

  return req.staff;
}

/**
 * The sign-in checks every router gets from `createApiRouter`, built once there. A router never
 * builds its own from the JWT secret.
 */
export interface IRouteAuth {
  /** A signed-in person (PIN or password). Sets `req.staff`. */
  requireStaff: RequestHandler;
  /** An approved device (`X-Device-Token`). Sets `req.device`. */
  requireDevice: RequestHandler;
  /** A paired device, even one still waiting for approval. Only for `GET /devices/me`. */
  requireDeviceEvenIfPending: RequestHandler;
}
