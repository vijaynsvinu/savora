import {
  isPermission,
  MAX_WRONG_PINS,
  PIN_LOCK_MINUTES,
  type IPinPadPerson,
  type ISignInResponse,
  type TPasswordSignInBody,
  type TPinSignInBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import type { IRequestDevice } from '../../lib/deviceAuth';
import { signStaffToken } from '../../lib/jwt';
import { hashSecret, verifySecret } from '../../lib/passwords';

const staffWithRole = {
  role: { include: { permissions: { where: { deletedAt: null } } } },
} as const;

type TStaff = NonNullable<Awaited<ReturnType<typeof findActiveStaff>>>;

function findActiveStaff(db: TDb, staffId: string) {
  return db.staff.findFirst({
    // A removed role signs nobody in, even if the person is still active
    where: {
      id: staffId,
      deletedAt: null,
      status: 'active',
      role: { deletedAt: null },
    },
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
    // The screens fill the {minutes} in their own translation of the code
    { minutes },
  );
}

/** Locks the name for 5 minutes, then answers that it is locked. */
async function lockName(db: TDb, staffId: string, now: Date): Promise<never> {
  const lockedUntil = new Date(now.getTime() + PIN_LOCK_MINUTES * 60_000);

  // Only the first one in sets the time, so tries arriving together do not push it later
  await db.staff.updateMany({
    where: { id: staffId, pinLockedUntil: null },
    data: { pinLockedUntil: lockedUntil },
  });

  const staff = await db.staff.findUniqueOrThrow({
    where: { id: staffId },
    select: { pinLockedUntil: true },
  });

  return throwLocked(staff.pinLockedUntil ?? lockedUntil, now);
}

/**
 * Uses up one of the three tries BEFORE the PIN or password is checked, in one step that cannot be
 * split. So a hundred guesses sent at the same moment get only three real checks, and the rest are
 * told the name is locked. Returns which try this is (1, 2 or 3).
 */
async function claimTry(db: TDb, staff: TStaff, now: Date): Promise<number> {
  if (staff.pinLockedUntil && staff.pinLockedUntil > now) {
    throwLocked(staff.pinLockedUntil, now);
  }

  // The 5 minutes are over: start counting again
  if (staff.pinLockedUntil) {
    await db.staff.updateMany({
      where: { id: staff.id, pinLockedUntil: { lte: now } },
      data: { failedPinCount: 0, pinLockedUntil: null },
    });
  }

  const { failedPinCount } = await db.staff.update({
    where: { id: staff.id },
    data: { failedPinCount: { increment: 1 } },
    select: { failedPinCount: true },
  });

  if (failedPinCount > MAX_WRONG_PINS) await lockName(db, staff.id, now);

  return failedPinCount;
}

/** After a wrong try: the third one locks the name. */
async function failTry(db: TDb, staffId: string, now: Date, tryNumber: number) {
  if (tryNumber >= MAX_WRONG_PINS) await lockName(db, staffId, now);
}

async function startSession(
  db: TDb,
  jwtSecret: string,
  staff: TStaff,
  now: Date,
  deviceId?: string,
): Promise<ISignInResponse> {
  // A right answer clears the tries. A lock that was set while this check was running stays,
  // so a right answer cannot undo a lock the guesses just earned.
  await db.staff.updateMany({
    where: { id: staff.id, pinLockedUntil: null },
    data: { failedPinCount: 0 },
  });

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
      ...(deviceId ? { deviceId } : {}),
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

/**
 * The names on the PIN pad of an approved device: active people of the device's branch who have a PIN.
 * Only an approved device may ask, so nobody on the Wi-Fi can list the staff. People checked in today
 * will come first once attendance is built (staff item 3); until then nobody is marked on shift.
 */
export async function listPinPadStaff(
  db: TDb,
  device: IRequestDevice,
): Promise<IPinPadPerson[]> {
  const rows = await db.staff.findMany({
    where: {
      branchId: device.branchId,
      deletedAt: null,
      status: 'active',
      pinHash: { not: null },
    },
    include: { role: { select: { name: true } } },
    orderBy: { name: 'asc' },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    roleName: row.role.name,
    onShift: false,
  }));
}

/**
 * PIN sign-in on an approved device. Three wrong PINs in a row lock the name for 5 minutes.
 * A person of another branch cannot sign in on this device: that is the same 401 as a wrong PIN.
 */
export async function signInWithPin(
  db: TDb,
  jwtSecret: string,
  body: TPinSignInBody,
  device: IRequestDevice,
  now: Date = new Date(),
): Promise<ISignInResponse> {
  const found = await findActiveStaff(db, body.staffId);
  const staff = found?.branchId === device.branchId ? found : null;
  const tryNumber = staff ? await claimTry(db, staff, now) : 0;

  const isCorrect = staff?.pinHash
    ? await verifySecret(body.pin, staff.pinHash)
    : await spendTimeLikeARealCheck(body.pin).then(() => false);

  if (!staff || !isCorrect) {
    if (staff) await failTry(db, staff.id, now, tryNumber);

    throw new AppError(401, 'auth.invalid_pin', 'That PIN is not correct.');
  }

  return startSession(db, jwtSecret, staff, now, device.id);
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
  const tryNumber = staff ? await claimTry(db, staff, now) : 0;

  const isCorrect = account
    ? await verifySecret(body.password, account.passwordHash)
    : await spendTimeLikeARealCheck(body.password).then(() => false);

  if (!staff || !isCorrect) {
    if (staff) await failTry(db, staff.id, now, tryNumber);

    throw new AppError(
      401,
      'auth.invalid_credentials',
      'The username or password is not correct.',
    );
  }

  return startSession(db, jwtSecret, staff, now);
}
