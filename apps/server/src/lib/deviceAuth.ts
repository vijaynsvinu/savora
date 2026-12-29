import {
  clientKindSchema,
  DEVICE_TOKEN_HEADER,
  type TClientKind,
} from '@savora/shared';
import type { Request, RequestHandler } from 'express';

import { AppError } from './AppError';
import { checkStaffSession } from './auth';
import type { TDb } from './db';
import { hashDeviceSecret } from './deviceSecret';
import { logger } from './logger';
import type { ISocketIdentity, TSocketAuthenticator } from './realtime';

declare global {
  // Express documents this namespace as the way to add a field to the request
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** The device that made the request. Set by `requireDevice`, read from its secret and never from the body. */
      device?: IRequestDevice;
    }
  }
}

export interface IRequestDevice {
  id: string;
  branchId: string;
  name: string;
  kind: TClientKind;
  status: 'pending' | 'approved' | 'blocked';
}

// Keeps "last seen" from writing to the database on every single request
const LAST_SEEN_EVERY_MS = 60_000;

/** Finds the device that owns a secret. Null when the secret is missing, wrong or the device was removed. */
export async function findDeviceBySecret(
  db: TDb,
  secret: string,
  now: Date = new Date(),
): Promise<IRequestDevice | null> {
  if (!secret) return null;

  const device = await db.device.findFirst({
    where: { tokenHash: hashDeviceSecret(secret), deletedAt: null },
  });

  if (!device) return null;

  if (
    !device.lastSeenAt ||
    now.getTime() - device.lastSeenAt.getTime() > LAST_SEEN_EVERY_MS
  ) {
    // Only a note for the Devices list: a busy database must not turn a good request into an error
    await db.device
      .updateMany({ where: { id: device.id }, data: { lastSeenAt: now } })
      .catch((error: unknown) => {
        logger.error('Could not save when a device was last seen.', error);
      });
  }

  return {
    id: device.id,
    branchId: device.branchId,
    name: device.name,
    kind: clientKindSchema.parse(device.kind),
    status: device.status,
  };
}

interface IRequireDeviceOptions {
  /** A device waiting for approval may ask who it is (`GET /devices/me`) and nothing else. */
  allowPending?: boolean;
}

/**
 * Needs `X-Device-Token`. An unknown secret is 401. A device that is waiting or blocked is 403
 * `device.not_approved`, even when the person on it still holds a valid sign-in token.
 */
export function createRequireDevice(
  db: TDb,
  { allowPending = false }: IRequireDeviceOptions = {},
): RequestHandler {
  return async (req, _res, next) => {
    const secret = String(req.headers[DEVICE_TOKEN_HEADER] ?? '');
    const device = await findDeviceBySecret(db, secret);

    if (!device) {
      throw new AppError(
        401,
        'auth.unauthorized',
        'This device is not paired.',
      );
    }

    const isAllowed =
      device.status === 'approved' ||
      (allowPending && device.status === 'pending');

    if (!isAllowed) {
      throw new AppError(
        403,
        'device.not_approved',
        'This device is not approved.',
      );
    }

    req.device = device;
    next();
  };
}

/**
 * The device of a request. Use it in a route instead of `req.device!`: when a route forgot
 * `requireDevice`, this answers 401 instead of crashing with a 500.
 */
export function getRequestDevice(req: Request): IRequestDevice {
  if (!req.device) {
    throw new AppError(401, 'auth.unauthorized', 'This device is not paired.');
  }

  return req.device;
}

/**
 * Screens where a person signs in. Their live connection needs that person's sign-in token as well
 * as the device secret, and hears only what the person may see (security review, 29 Dec 2026;
 * docs/specs/everyday-live-updates.md). Kitchen screens, token screens and kiosks run with nobody
 * signed in and get their own narrow feeds instead.
 */
export const STAFF_SCREEN_KINDS: readonly TClientKind[] = [
  'counter',
  'captain',
  'owner',
];

/**
 * Lets a live connection in only if it brings the secret of an approved device and, for a staff
 * screen, a sign-in token that is still good for this device. The branch, the name and the kind
 * come from the device on the server, and the permissions from the database, never from what the
 * connection says.
 */
export function createSocketAuthenticator(
  db: TDb,
  jwtSecret: string,
): TSocketAuthenticator {
  return async (handshakeAuth): Promise<ISocketIdentity> => {
    const device = await findDeviceBySecret(
      db,
      String(handshakeAuth.deviceToken ?? ''),
    );

    if (device?.status !== 'approved') throw new Error('Device not approved.');

    const identity: ISocketIdentity = {
      branchId: device.branchId,
      deviceId: device.id,
      name: device.name,
      kind: device.kind,
    };

    if (!STAFF_SCREEN_KINDS.includes(device.kind)) return identity;

    // Throws when the token is missing, ended, for another branch or carried from another device
    const { staff, tokenVersion, expiresAt } = await checkStaffSession(
      db,
      jwtSecret,
      String(handshakeAuth.token ?? ''),
      async () => device,
    );

    if (staff.branchId !== device.branchId) {
      throw new Error('Signed in for another branch.');
    }

    return {
      ...identity,
      staff: {
        staffId: staff.staffId,
        permissions: staff.permissions,
        tokenVersion,
        expiresAt,
      },
    };
  };
}
