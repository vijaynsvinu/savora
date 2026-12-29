import {
  permissionSchema,
  TOKEN_LIFETIME_HOURS,
  type IStaffContext,
} from '@savora/shared';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';

import { AppError } from './AppError';

const claimsSchema = z.object({
  sub: z.string(),
  branchId: z.string(),
  roleId: z.string(),
  permissions: z.array(permissionSchema),
  deviceId: z.string().optional(),
  // The person's token version when this was made. Tokens made before the field existed count as 0.
  tv: z.number().int().min(0).default(0),
  exp: z.number(),
});

/** A checked token: who it is for, the token version it was made with, and when it ends. */
export interface IVerifiedStaffToken {
  context: IStaffContext;
  tokenVersion: number;
  expiresAt: Date;
}

function toKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

/**
 * Signs a sign-in token that lasts one shift. Returns the token and when it ends. `tokenVersion` is
 * the person's `Staff.tokenVersion` now: signing out raises it, which ends this token.
 */
export async function signStaffToken(
  secret: string,
  context: IStaffContext,
  now: Date = new Date(),
  tokenVersion = 0,
): Promise<{ token: string; expiresAt: Date }> {
  const expiresAt = new Date(
    now.getTime() + TOKEN_LIFETIME_HOURS * 60 * 60 * 1000,
  );
  const token = await new SignJWT({
    branchId: context.branchId,
    roleId: context.roleId,
    permissions: context.permissions,
    ...(context.deviceId ? { deviceId: context.deviceId } : {}),
    tv: tokenVersion,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(context.staffId)
    .setIssuedAt(Math.floor(now.getTime() / 1000))
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(toKey(secret));

  return { token, expiresAt };
}

/** Reads a token. A wrong, changed or ended token is a 401. */
export async function verifyStaffToken(
  secret: string,
  token: string,
  now: Date = new Date(),
): Promise<IStaffContext> {
  return (await readStaffToken(secret, token, now)).context;
}

/** Like `verifyStaffToken`, with the token version and the end time as well. */
export async function readStaffToken(
  secret: string,
  token: string,
  now: Date = new Date(),
): Promise<IVerifiedStaffToken> {
  try {
    const { payload } = await jwtVerify(token, toKey(secret), {
      algorithms: ['HS256'],
      currentDate: now,
    });
    const claims = claimsSchema.parse(payload);

    return {
      context: {
        staffId: claims.sub,
        branchId: claims.branchId,
        roleId: claims.roleId,
        permissions: claims.permissions,
        ...(claims.deviceId ? { deviceId: claims.deviceId } : {}),
      },
      tokenVersion: claims.tv,
      expiresAt: new Date(claims.exp * 1000),
    };
  } catch {
    // Why it failed (ended, changed, wrong secret) is not the caller's business
    throw new AppError(401, 'auth.unauthorized', 'Please sign in.');
  }
}
