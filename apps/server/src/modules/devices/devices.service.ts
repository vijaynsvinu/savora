import {
  PAIRING_CODE_MINUTES,
  clientKindSchema,
  deviceLifecycle,
  startsInFocusByDefault,
  type IDevice,
  type IDeviceSelf,
  type IJoinDeviceResponse,
  type IPairingCode,
  type IPairingQrPayload,
  type TFocusExitBody,
  type TApproveDeviceBody,
  type TJoinDeviceBody,
  type TUpdateDeviceBody,
} from '@savora/shared';
import { networkInterfaces } from 'node:os';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import {
  hashDeviceSecret,
  hashPairingCode,
  newDeviceSecret,
  newPairingCode,
} from '../../lib/deviceSecret';
import {
  chooseLocalUrl,
  getTypedAddress,
  type TAddressDetector,
} from '../../lib/localAddress';
import { disconnectDevice } from '../../lib/realtime';
import { saveAndEmitEvent } from '../../lib/events';
import type { IRequestDevice } from '../../lib/deviceAuth';
import { afterCommit, runInTransaction, type TTx } from '../../lib/transaction';
import { verifyStaffPin } from '../auth/auth.service';

type TDeviceRow = Awaited<ReturnType<TDb['device']['findFirstOrThrow']>>;

export function toDevice(row: TDeviceRow): IDevice {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform,
    kind: clientKindSchema.parse(row.kind),
    status: row.status,
    startsInFocus: row.startsInFocus,
    lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

// A setting holds JSON text. These two say how the main computer is reached (settings screen, item 1.7)
async function readAddressSetting(
  db: TDb,
  branchId: string,
  key: 'network.localUrl' | 'network.tunnelUrl',
): Promise<string | null> {
  const rows = await db.setting.findMany({
    where: {
      key,
      deletedAt: null,
      OR: [{ branchId }, { branchId: null }],
    },
  });
  // The branch's own value wins over the business default
  const row = rows.find((item) => item.branchId === branchId) ?? rows[0];

  try {
    const value: unknown = row ? JSON.parse(row.value) : null;

    return typeof value === 'string' && value ? value : null;
  } catch {
    return null;
  }
}

/**
 * The address `savora.local` leads to: the typed one when it is this computer's (decision 178),
 * else the one found.
 */
export async function getAnnouncedAddress(
  db: TDb,
  detectAddress: TAddressDetector,
): Promise<string | null> {
  const branch = await db.branch.findFirst({
    where: { deletedAt: null },
    orderBy: { id: 'asc' },
    select: { id: true },
  });
  const setting = branch
    ? await readAddressSetting(db, branch.id, 'network.localUrl')
    : null;

  return getTypedAddress(setting, networkInterfaces()) ?? detectAddress();
}

/** What phones need to know about this server. Set once at start. */
export interface IShopServer {
  serverId: string;
  certFingerprint: string;
  httpsPort: number;
  detectAddress: TAddressDetector;
}

async function getLocalUrl(
  db: TDb,
  server: IShopServer,
  branchId: string,
  requestOrigin: string,
): Promise<string | null> {
  const setting = await readAddressSetting(db, branchId, 'network.localUrl');

  return chooseLocalUrl({
    setting,
    detected: await server.detectAddress(),
    requestOrigin,
    httpsPort: server.httpsPort,
  });
}

interface IPairingCodeInput {
  staffId: string;
  branchId: string;
  /** Where the owner is reading this from. The last way to find the local address. */
  requestOrigin: string;
}

/** Makes a one-time code, valid for 10 minutes, and the QR text a new device scans. */
export async function makePairingCode(
  db: TDb,
  server: IShopServer,
  input: IPairingCodeInput,
  now: Date = new Date(),
): Promise<IPairingCode> {
  const code = newPairingCode();
  const expiresAt = new Date(now.getTime() + PAIRING_CODE_MINUTES * 60_000);

  await runInTransaction(db, async (tx) => {
    const row = await tx.pairingCode.create({
      data: {
        branchId: input.branchId,
        createdById: input.staffId,
        codeHash: hashPairingCode(code),
        expiresAt,
      },
    });

    // The code itself is never written down, only who made one and when it ends
    await writeAuditLog(tx, {
      branchId: input.branchId,
      entity: 'pairing_code',
      entityId: row.id,
      action: 'device.pairing_code',
      userId: input.staffId,
      after: { expiresAt: expiresAt.toISOString() },
    });
  });

  const payload: IPairingQrPayload = {
    localUrl: await getLocalUrl(
      db,
      server,
      input.branchId,
      input.requestOrigin,
    ),
    tunnelUrl: await readAddressSetting(
      db,
      input.branchId,
      'network.tunnelUrl',
    ),
    serverId: server.serverId,
    certFingerprint: server.certFingerprint,
    code,
  };

  return {
    qr: JSON.stringify(payload),
    code,
    expiresAt: expiresAt.toISOString(),
  };
}

async function announce(tx: TTx, row: TDeviceRow, userId?: string) {
  await saveAndEmitEvent(tx, {
    branchId: row.branchId,
    type: 'device.changed',
    entity: 'device',
    entityId: row.id,
    payload: toDevice(row),
    ...(userId ? { userId } : {}),
  });
}

async function audit(
  tx: TTx,
  row: TDeviceRow,
  action: string,
  userId: string | null,
  before: unknown,
) {
  await writeAuditLog(tx, {
    branchId: row.branchId,
    entity: 'device',
    entityId: row.id,
    action,
    userId,
    before,
    after: toDevice(row),
  });
}

/**
 * The device that finished first-run setup, approved at once as the owner's (decision 181). Returns
 * its secret, which is never written down.
 */
export async function createOwnerDevice(
  tx: TTx,
  input: {
    branchId: string;
    ownerStaffId: string;
    name: string;
    platform: TJoinDeviceBody['platform'];
    kind: 'owner' | 'counter';
  },
): Promise<string> {
  const secret = newDeviceSecret();
  const device = await tx.device.create({
    data: {
      branchId: input.branchId,
      name: input.name,
      platform: input.platform,
      kind: input.kind,
      startsInFocus: startsInFocusByDefault(input.kind),
      tokenHash: hashDeviceSecret(secret),
      status: 'approved',
    },
  });

  await audit(tx, device, 'device.approve', input.ownerStaffId, null);
  await announce(tx, device, input.ownerStaffId);

  return secret;
}

/** A new device asks to join with a code. It stays pending until the owner approves it. */
export async function requestJoin(
  db: TDb,
  body: TJoinDeviceBody,
  now: Date = new Date(),
): Promise<IJoinDeviceResponse> {
  return runInTransaction(db, async (tx) => {
    const codeHash = hashPairingCode(body.code);

    // One step that cannot be split, so a code works once even when two phones use it together
    const claimed = await tx.pairingCode.updateMany({
      where: {
        codeHash,
        usedAt: null,
        deletedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    const pairing =
      claimed.count === 1
        ? await tx.pairingCode.findUnique({ where: { codeHash } })
        : null;

    if (!pairing) {
      throw new AppError(
        400,
        'device.code_invalid',
        'That code is not valid or has run out.',
      );
    }

    const secret = newDeviceSecret();
    const device = await tx.device.create({
      data: {
        branchId: pairing.branchId,
        name: body.name,
        platform: body.platform,
        kind: body.kind,
        startsInFocus: startsInFocusByDefault(body.kind),
        tokenHash: hashDeviceSecret(secret),
        status: 'pending',
      },
    });

    // Nobody signed in made this one: the pairing code is the permission, so there is no person to record
    await audit(tx, device, 'device.join', null, null);
    await announce(tx, device);

    return { deviceId: device.id, secret };
  });
}

export async function listDevices(
  db: TDb,
  branchId: string,
): Promise<IDevice[]> {
  const rows = await db.device.findMany({
    where: { branchId, deletedAt: null },
    orderBy: { id: 'asc' },
  });

  return rows.map(toDevice);
}

async function findInBranch(
  tx: TTx | TDb,
  branchId: string,
  deviceId: string,
): Promise<TDeviceRow> {
  const row = await tx.device.findFirst({
    where: { id: deviceId, branchId, deletedAt: null },
  });

  if (!row) throw new AppError(404, 'request.not_found', 'Device not found.');

  return row;
}

export async function getDevice(
  db: TDb,
  branchId: string,
  deviceId: string,
): Promise<IDevice> {
  return toDevice(await findInBranch(db, branchId, deviceId));
}

/**
 * The device asking about itself. An approved one also learns where the server is on the Wi-Fi now,
 * so it can repair an address that changed (decision 141).
 */
export async function getOwnDevice(
  db: TDb,
  server: IShopServer,
  branchId: string,
  deviceId: string,
  requestOrigin: string,
): Promise<IDeviceSelf> {
  const device = await getDevice(db, branchId, deviceId);
  const localUrl =
    device.status === 'approved'
      ? await getLocalUrl(db, server, branchId, requestOrigin)
      : null;

  return { ...device, localUrl };
}

interface IActor {
  staffId: string;
  branchId: string;
}

/**
 * A waiting device is approved, and a blocked one can be approved again (a phone that was found).
 * The approver sets its kind: a phone cannot make itself a counter or the owner's phone by what it
 * asked for when it joined. A new kind gets that kind's focus default.
 */
export async function approveDevice(
  db: TDb,
  actor: IActor,
  deviceId: string,
  body: TApproveDeviceBody,
): Promise<IDevice> {
  return runInTransaction(db, async (tx) => {
    const before = await findInBranch(tx, actor.branchId, deviceId);

    if (!deviceLifecycle.canMove(before.status, 'approved')) {
      throw new AppError(
        409,
        'request.conflict',
        'This device is already approved.',
      );
    }

    // Only if it still has the status we just read, so two owners acting together cannot clash
    const changed = await tx.device.updateMany({
      where: { id: deviceId, status: before.status },
      data: {
        status: 'approved',
        kind: body.kind,
        startsInFocus:
          before.kind === body.kind
            ? before.startsInFocus
            : startsInFocusByDefault(body.kind),
      },
    });

    if (changed.count !== 1) {
      throw new AppError(
        409,
        'request.conflict',
        'The device was changed by someone else. Look again.',
      );
    }

    const row = await findInBranch(tx, actor.branchId, deviceId);

    await audit(tx, row, 'device.approve', actor.staffId, toDevice(before));
    await announce(tx, row, actor.staffId);

    return toDevice(row);
  });
}

/**
 * Blocks a device (or declines one that is waiting). Its secret stops working on the next request, a
 * sign-in token it holds stops working too, and its live connections are cut as soon as this saves.
 */
export async function blockDevice(
  db: TDb,
  actor: IActor,
  deviceId: string,
): Promise<IDevice> {
  return runInTransaction(db, async (tx) => {
    const before = await findInBranch(tx, actor.branchId, deviceId);

    if (!deviceLifecycle.canMove(before.status, 'blocked')) {
      throw new AppError(
        409,
        'request.conflict',
        'This device is already blocked.',
      );
    }

    // Only if it still has the status we just read, so two owners acting together cannot clash
    const changed = await tx.device.updateMany({
      where: { id: deviceId, status: before.status },
      data: { status: 'blocked' },
    });

    if (changed.count !== 1) {
      throw new AppError(
        409,
        'request.conflict',
        'The device was changed by someone else. Look again.',
      );
    }

    const row = await findInBranch(tx, actor.branchId, deviceId);

    await audit(tx, row, 'device.block', actor.staffId, toDevice(before));
    await announce(tx, row, actor.staffId);
    afterCommit(tx, () => disconnectDevice(deviceId));

    return toDevice(row);
  });
}

export async function updateDevice(
  db: TDb,
  actor: IActor,
  deviceId: string,
  body: TUpdateDeviceBody,
): Promise<IDevice> {
  return runInTransaction(db, async (tx) => {
    const before = await findInBranch(tx, actor.branchId, deviceId);

    const startsInFocus =
      body.startsInFocus ??
      (before.kind === body.kind
        ? before.startsInFocus
        : startsInFocusByDefault(body.kind));

    await tx.device.update({
      where: { id: deviceId },
      data: { name: body.name, kind: body.kind, startsInFocus },
    });

    const row = await findInBranch(tx, actor.branchId, deviceId);

    await audit(tx, row, 'device.update', actor.staffId, toDevice(before));
    await announce(tx, row, actor.staffId);

    // A new kind means different live updates, and a new name shows in the list of who is connected.
    // Both are read when a screen connects, so it connects again.
    if (before.kind !== row.kind || before.name !== row.name) {
      afterCommit(tx, () => disconnectDevice(deviceId));
    }

    return toDevice(row);
  });
}

/**
 * Lets a locked screen (kitchen, token) leave focus mode when someone who manages devices types
 * their PIN. Nobody is signed in by it, and nothing about the device changes.
 */
export async function exitFocusMode(
  db: TDb,
  device: IRequestDevice,
  body: TFocusExitBody,
): Promise<void> {
  // Before the transaction, so a wrong PIN stays counted
  const approver = await verifyStaffPin(db, device, {
    staffId: body.approverStaffId,
    pin: body.approverPin,
  });
  const mayManage = approver.role.permissions.some(
    (row) => row.permission === 'device.manage',
  );

  if (!mayManage) {
    throw new AppError(
      403,
      'auth.forbidden',
      'You are not allowed to do this.',
    );
  }

  await runInTransaction(db, async (tx) => {
    await writeAuditLog(tx, {
      branchId: device.branchId,
      entity: 'device',
      entityId: device.id,
      action: 'device.focus_exit',
      userId: approver.id,
    });
  });
}
