import {
  isPermission,
  type IPinPadPerson,
  type ISignInResponse,
  type IStaffContext,
  type TPasswordSignInBody,
  type TPinSignInBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import type { IRequestDevice } from '../../lib/deviceAuth';
import { signStaffToken } from '../../lib/jwt';
import { hashSecret, verifySecret } from '../../lib/passwords';
import { disconnectStaff } from '../../lib/realtime';
import { afterCommit, runInTransaction, type TTx } from '../../lib/transaction';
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
    staff.tokenVersion,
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
 * wrong PINs within 15 minutes on one device, whichever names were picked, lock that device's PIN
 * pad for 15 minutes. A person of another branch cannot sign in on this device: that is the same 401 as a wrong
 * PIN, and it counts against the device too.
 */
export async function signInWithPin(
  db: TDb,
  jwtSecret: string,
  body: TPinSignInBody,
  device: IRequestDevice,
  now: Date = new Date(),
): Promise<ISignInResponse> {
  const staff = await verifyStaffPin(db, device, body, now);

  return startSession(db, jwtSecret, staff, now, device.id);
}

/**
 * Checks a person's PIN typed on a device, with the locks above, and returns the person. Also used
 * where someone approves a step without signing in. Never call it inside a transaction: a wrong PIN
 * throws, and a rollback would forget that it was tried.
 */
export async function verifyStaffPin(
  db: TDb,
  device: Pick<IRequestDevice, 'id' | 'branchId'>,
  body: TPinSignInBody,
  now: Date = new Date(),
): Promise<TStaff> {
  const found = await findActiveStaff(db, body.staffId);
  const staff = found?.branchId === device.branchId ? found : null;
  const deviceTries = deviceTryCounter(db, device.id);
  const staffTries = staff ? staffTryCounter(db, staff.id) : null;
  const deviceLockedUntil = await deviceTries.readLockedUntil();

  // A locked PIN pad refuses before anything is counted, so waiting people do not lock their names
  if (deviceLockedUntil && isLocked(deviceLockedUntil, now)) {
    throwLocked(deviceTries.rule, deviceLockedUntil, now);
  }

  // The name's try first: a burst of guesses on one name is stopped by its own lock and never
  // reaches the device's count
  const staffTry =
    staff && staffTries
      ? await claimTry(staffTries, staff.pinLockedUntil, now)
      : 0;
  const deviceTry = await claimTry(deviceTries, deviceLockedUntil, now).catch(
    async (error: unknown) => {
      // The device refused before the PIN was checked: the name's try was never used, so give it back
      await staffTries?.releaseTry();
      throw error;
    },
  );

  const isCorrect = staff?.pinHash
    ? await verifySecret(body.pin, staff.pinHash)
    : await spendTimeLikeARealCheck(body.pin).then(() => false);

  if (!staff || !isCorrect) {
    const nameLockEnds = staffTries
      ? await recordWrongTry(staffTries, staffTry, now)
      : null;
    const deviceLockEnds = await recordWrongTry(deviceTries, deviceTry, now);

    // The device lock says more: no name can sign in here until it ends
    if (deviceLockEnds) throwLocked(deviceTries.rule, deviceLockEnds, now);
    if (staffTries && nameLockEnds) {
      throwLocked(staffTries.rule, nameLockEnds, now);
    }

    throw new AppError(401, 'auth.invalid_pin', 'That PIN is not correct.');
  }

  // A right PIN gives back only its own try, so nobody can wipe the device's count with their PIN
  await deviceTries.releaseTry();
  // A right PIN clears the name's tries. A lock that was set while this check was running stays,
  // so a right PIN cannot undo a lock the guesses just earned.
  await staffTryCounter(db, staff.id).clearTries();

  return staff;
}

/**
 * Password sign-in for the owner and managers. A wrong password never counts against the PIN's
 * wrong-try counter, so guessing passwords from the internet can never lock a person's PIN pad name.
 * A right one clears it. Its own limits are counted in the route (lib/rateLimit.ts).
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

  const isCorrect = account
    ? await verifySecret(body.password, account.passwordHash)
    : await spendTimeLikeARealCheck(body.password).then(() => false);

  if (!staff || !isCorrect) {
    throw new AppError(
      401,
      'auth.invalid_credentials',
      'The username or password is not correct.',
    );
  }

  // Signing in with the password also clears the name's wrong PINs, without undoing a lock
  await staffTryCounter(db, staff.id).clearTries();

  return startSession(db, jwtSecret, staff, now);
}

/**
 * Ends every sign-in token the person holds, on every device, and cuts their live connections once
 * the change is saved. For sign-out now; the staff screens (8.x) call it too when a PIN or password
 * changes, and when someone is made inactive
 * or removed: requests refuse them anyway, but an open live connection is only cut by this.
 */
export async function endStaffSessions(
  tx: TTx,
  staffId: string,
): Promise<void> {
  await tx.staff.update({
    where: { id: staffId },
    data: { tokenVersion: { increment: 1 } },
  });
  afterCommit(tx, () => disconnectStaff(staffId));
}

/**
 * Signs the person out. Their token stops working at once, and so does every other token they hold
 * (a phone and a counter alike), because tokens are ended by a version per person (security review,
 * 29 Dec 2026). The next person on a shared counter signs in as usual.
 */
export async function signOut(db: TDb, staff: IStaffContext): Promise<void> {
  await runInTransaction(db, async (tx) => {
    await endStaffSessions(tx, staff.staffId);
    await writeAuditLog(tx, {
      branchId: staff.branchId,
      entity: 'staff',
      entityId: staff.staffId,
      action: 'auth.sign_out',
      userId: staff.staffId,
      ...(staff.deviceId ? { after: { deviceId: staff.deviceId } } : {}),
    });
  });
}
