import {
  isPermission,
  MAX_WRONG_PINS,
  PIN_LOCK_MINUTES,
  type ISignInResponse,
  type TPasswordSignInBody,
  type TPinSignInBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import { signStaffToken } from '../../lib/jwt';
import { hashSecret, verifySecret } from '../../lib/passwords';
import { runInTransaction } from '../../lib/transaction';

const staffWithRole = {
  role: { include: { permissions: { where: { deletedAt: null } } } },
} as const;

type TStaff = NonNullable<Awaited<ReturnType<typeof findActiveStaff>>>;

function findActiveStaff(db: TDb, staffId: string) {
  return db.staff.findFirst({
    where: { id: staffId, deletedAt: null, status: 'active' },
    include: staffWithRole,
  });
}

// Checked against when a name does not exist, so a missing name takes as long as a wrong PIN
let missingNameHash: Promise<string> | undefined;

async function spendTimeLikeARealCheck(secret: string): Promise<void> {
  missingNameHash ??= hashSecret('not-a-real-secret');
  await verifySecret(secret, await missingNameHash);
}

function getMinutesLeft(lockedUntil: Date, now: Date): number {
  return Math.max(
    1,
    Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000),
  );
}

function throwLocked(lockedUntil: Date, now: Date): never {
  const minutes = getMinutesLeft(lockedUntil, now);

  throw new AppError(
    429,
    'auth.pin_locked',
    `Too many wrong tries. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
  );
}

/** Lets a name try again once its 5 minutes are over. */
async function clearEndedLock(
  db: TDb,
  staff: TStaff,
  now: Date,
): Promise<void> {
  if (staff.pinLockedUntil && staff.pinLockedUntil <= now) {
    await db.staff.update({
      where: { id: staff.id },
      data: { failedPinCount: 0, pinLockedUntil: null },
    });
  }
}

/** Counts a wrong try. The third one in a row locks the name for 5 minutes. */
async function recordWrongTry(
  db: TDb,
  staffId: string,
  now: Date,
): Promise<Date | null> {
  return runInTransaction(db, async (tx) => {
    const { failedPinCount } = await tx.staff.update({
      where: { id: staffId },
      data: { failedPinCount: { increment: 1 } },
    });

    if (failedPinCount < MAX_WRONG_PINS) return null;

    const lockedUntil = new Date(now.getTime() + PIN_LOCK_MINUTES * 60_000);

    await tx.staff.update({
      where: { id: staffId },
      data: { failedPinCount: 0, pinLockedUntil: lockedUntil },
    });

    return lockedUntil;
  });
}

async function startSession(
  db: TDb,
  jwtSecret: string,
  staff: TStaff,
  now: Date,
): Promise<ISignInResponse> {
  if (staff.failedPinCount > 0) {
    await db.staff.update({
      where: { id: staff.id },
      data: { failedPinCount: 0, pinLockedUntil: null },
    });
  }

  const permissions = staff.role.permissions
    .map((row) => row.permission)
    .filter(isPermission)
    .sort();
  const { token, expiresAt } = await signStaffToken(
    jwtSecret,
    {
      staffId: staff.id,
      branchId: staff.branchId,
      roleId: staff.roleId,
      permissions,
    },
    now,
  );

  return {
    token,
    expiresAt: expiresAt.toISOString(),
    staff: {
      id: staff.id,
      name: staff.name,
      branchId: staff.branchId,
      roleId: staff.roleId,
      roleName: staff.role.name,
    },
    permissions,
  };
}

/** PIN sign-in. Three wrong PINs in a row lock the name for 5 minutes. */
export async function signInWithPin(
  db: TDb,
  jwtSecret: string,
  body: TPinSignInBody,
  now: Date = new Date(),
): Promise<ISignInResponse> {
  const staff = await findActiveStaff(db, body.staffId);

  if (staff?.pinLockedUntil && staff.pinLockedUntil > now) {
    throwLocked(staff.pinLockedUntil, now);
  }

  if (staff) await clearEndedLock(db, staff, now);

  const isCorrect = staff?.pinHash
    ? await verifySecret(body.pin, staff.pinHash)
    : await spendTimeLikeARealCheck(body.pin).then(() => false);

  if (!staff || !isCorrect) {
    const lockedUntil = staff ? await recordWrongTry(db, staff.id, now) : null;

    if (lockedUntil) throwLocked(lockedUntil, now);

    throw new AppError(401, 'auth.invalid_pin', 'That PIN is not correct.');
  }

  return startSession(db, jwtSecret, staff, now);
}

/**
 * Password sign-in for the owner and managers. It shares the same wrong-try counter and lock as the
 * PIN, because both open the same person's account.
 */
export async function signInWithPassword(
  db: TDb,
  jwtSecret: string,
  body: TPasswordSignInBody,
  now: Date = new Date(),
): Promise<ISignInResponse> {
  const account = await db.userAccount.findFirst({
    where: { username: body.username, isActive: true, deletedAt: null },
  });
  const staff = account ? await findActiveStaff(db, account.staffId) : null;

  if (staff?.pinLockedUntil && staff.pinLockedUntil > now) {
    throwLocked(staff.pinLockedUntil, now);
  }

  if (staff) await clearEndedLock(db, staff, now);

  const isCorrect = account
    ? await verifySecret(body.password, account.passwordHash)
    : await spendTimeLikeARealCheck(body.password).then(() => false);

  if (!staff || !isCorrect) {
    const lockedUntil = staff ? await recordWrongTry(db, staff.id, now) : null;

    if (lockedUntil) throwLocked(lockedUntil, now);

    throw new AppError(
      401,
      'auth.invalid_credentials',
      'The username or password is not correct.',
    );
  }

  return startSession(db, jwtSecret, staff, now);
}
