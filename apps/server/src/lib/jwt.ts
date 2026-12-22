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
});

function toKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

/** Signs a sign-in token that lasts one shift. Returns the token and when it ends. */
export async function signStaffToken(
  secret: string,
  context: IStaffContext,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const expiresAt = new Date(
    now.getTime() + TOKEN_LIFETIME_HOURS * 60 * 60 * 1000,
  );
  const token = await new SignJWT({
    branchId: context.branchId,
    roleId: context.roleId,
    permissions: context.permissions,
    ...(context.deviceId ? { deviceId: context.deviceId } : {}),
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
  try {
    const { payload } = await jwtVerify(token, toKey(secret), {
      algorithms: ['HS256'],
      currentDate: now,
    });
    const claims = claimsSchema.parse(payload);

    return {
      staffId: claims.sub,
      branchId: claims.branchId,
      roleId: claims.roleId,
      permissions: claims.permissions,
      ...(claims.deviceId ? { deviceId: claims.deviceId } : {}),
    };
  } catch {
    // Why it failed (ended, changed, wrong secret) is not the caller's business
    throw new AppError(401, 'auth.unauthorized', 'Please sign in.');
  }
}
