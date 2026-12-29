import {
  DEVICE_TOKEN_HEADER,
  isPermission,
  type IStaffContext,
} from '@savora/shared';
import type { Request, RequestHandler } from 'express';

import { AppError } from './AppError';
import type { TDb } from './db';
import { findDeviceBySecret } from './deviceAuth';
import { readStaffToken } from './jwt';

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

/** The device a request or a live connection came from, as far as sign-in needs to know it. */
interface IPresentedDevice {
  id: string;
  branchId: string;
  status: 'pending' | 'approved' | 'blocked';
}

/** A checked sign-in, with when its token ends. */
export interface ISignedInSession {
  staff: IStaffContext;
  tokenVersion: number;
  expiresAt: Date;
}

const signInAgain = () =>
  new AppError(401, 'auth.unauthorized', 'Please sign in.');

/**
 * Checks a sign-in token, then the database, for a request or a live connection.
 *
 * - The person must still be active in the token's branch, with a role that exists, and the token
 *   must carry the person's current `tokenVersion`, so signing out ends it at once.
 * - A token made by a PIN sign-in names its device. It works only when that same device's secret
 *   comes with it (`X-Device-Token`), so a token copied off a counter is no use anywhere else. The
 *   owner's password sign-in names no device and works from anywhere, as before.
 * - A blocked or waiting device is 403 `device.not_approved`, even with a valid token.
 *
 * The role and permissions are read from the database every time, so a role change works at once.
 * Only who signed in, and on which device, comes from the token.
 */
export async function checkStaffSession(
  db: TDb,
  secret: string,
  token: string,
  readDevice: () => Promise<IPresentedDevice | null>,
): Promise<ISignedInSession> {
  if (!token) throw signInAgain();

  const { context, tokenVersion, expiresAt } = await readStaffToken(
    secret,
    token,
  );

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
      tokenVersion: true,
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

  if (
    staff?.branchId !== context.branchId ||
    staff.tokenVersion !== tokenVersion
  ) {
    throw signInAgain();
  }

  if (context.deviceId) {
    const device = await readDevice();

    // No secret, or another device's: the token was carried away from where it was made
    if (
      device?.id !== context.deviceId ||
      device.branchId !== context.branchId
    ) {
      throw signInAgain();
    }

    if (device.status !== 'approved') {
      throw new AppError(
        403,
        'device.not_approved',
        'This device is not approved.',
      );
    }
  }

  return {
    staff: {
      ...context,
      roleId: staff.roleId,
      permissions: staff.role.permissions
        .map((row) => row.permission)
        .filter(isPermission)
        .sort(),
    },
    tokenVersion,
    expiresAt,
  };
}

/**
 * Needs `Authorization: Bearer <token>` from a PIN or password sign-in, and, for a PIN sign-in, the
 * same device's `X-Device-Token`. See `checkStaffSession`.
 */
export function createAuthenticateStaff(
  db: TDb,
  secret: string,
): RequestHandler {
  return async (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const { staff } = await checkStaffSession(db, secret, token, () =>
      findDeviceBySecret(db, String(req.headers[DEVICE_TOKEN_HEADER] ?? '')),
    );

    req.staff = staff;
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
