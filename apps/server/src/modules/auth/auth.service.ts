import {
  isPermission,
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
import {
  claimTry,
  deviceTryCounter,
  isLocked,
  recordWrongTry,
  staffTryCounter,
  throwLocked,
} from './signInLocks';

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

async function startSession(
  db: TDb,
  jwtSecret: string,
  staff: TStaff,
  now: Date,
  deviceId?: string,
): Promise<ISignInResponse> {
  // A right answer clears the tries. A lock that was set while this check was running stays,
  // so a right answer cannot undo a lock the guesses just earned.
  await staffTryCounter(db, staff.id).clearTries();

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
 * PIN sign-in on an approved device. Three wrong PINs in a row lock the name for 5 minutes, and ten
 * wrong PINs in a row on one device, whichever names were picked, lock that device's PIN pad for 15
 * minutes. A person of another branch cannot sign in on this device: that is the same 401 as a wrong
 * PIN, and it counts against the device too.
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
  const deviceTries = deviceTryCounter(db, device.id);
  const staffTries = staff ? staffTryCounter(db, staff.id) : null;

  // A name that is already locked is refused before it can use up one of the device's tries
  if (
    staffTries &&
    staff?.pinLockedUntil &&
    isLocked(staff.pinLockedUntil, now)
  ) {
    throwLocked(staffTries.rule, staff.pinLockedUntil, now);
  }

  const deviceTry = await claimTry(
    deviceTries,
    await deviceTries.readLockedUntil(),
    now,
  );
  const staffTry =
    staff && staffTries
      ? await claimTry(staffTries, staff.pinLockedUntil, now)
      : 0;

  const isCorrect = staff?.pinHash
    ? await verifySecret(body.pin, staff.pinHash)
    : await spendTimeLikeARealCheck(body.pin).then(() => false);

  if (!staff || !isCorrect) {
    const nameLockedUntil = staffTries
      ? await recordWrongTry(staffTries, staffTry, now)
      : null;
    const deviceLockedUntil = await recordWrongTry(deviceTries, deviceTry, now);

    // The device lock says more: no name can sign in here until it ends
    if (deviceLockedUntil)
      throwLocked(deviceTries.rule, deviceLockedUntil, now);
    if (staffTries && nameLockedUntil) {
      throwLocked(staffTries.rule, nameLockedUntil, now);
    }

    throw new AppError(401, 'auth.invalid_pin', 'That PIN is not correct.');
  }

  await deviceTries.clearTries();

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
  const staffTries = staff ? staffTryCounter(db, staff.id) : null;
  const tryNumber =
    staff && staffTries
      ? await claimTry(staffTries, staff.pinLockedUntil, now)
      : 0;

  const isCorrect = account
    ? await verifySecret(body.password, account.passwordHash)
    : await spendTimeLikeARealCheck(body.password).then(() => false);

  if (!staff || !isCorrect) {
    const lockedUntil = staffTries
      ? await recordWrongTry(staffTries, tryNumber, now)
      : null;

    if (staffTries && lockedUntil)
      throwLocked(staffTries.rule, lockedUntil, now);

    throw new AppError(
      401,
      'auth.invalid_credentials',
      'The username or password is not correct.',
    );
  }

  return startSession(db, jwtSecret, staff, now);
}
