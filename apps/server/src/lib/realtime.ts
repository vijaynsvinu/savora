import type { Server as HttpServer } from 'node:http';

import {
  SOCKET_EVENTS,
  type ILiveEvent,
  type IPresenceClient,
  type TClientKind,
  type TPermission,
} from '@savora/shared';
import type { Server, Socket } from 'socket.io';

import type { TDb } from './db';
import type { TEventEmitter } from './events';
import { logger } from './logger';
import { createPresenceSender, type IPresenceTimes } from './presence';

/** Who a connected device is. The sign-in layers (1.4 and 1.5) decide this. */
export interface ISocketIdentity {
  branchId: string;
  deviceId?: string;
  name: string;
  kind: TClientKind;
  /**
   * The person signed in on a staff screen (counter, captain, owner), checked from their sign-in
   * token when the device connected. Missing for kitchen screens, token screens and kiosks.
   */
  staff?: {
    staffId: string;
    permissions: TPermission[];
    /** The person's version when the token was checked. It goes up when they sign out. */
    tokenVersion: number;
    /** When the sign-in token ends. The connection is cut then. */
    expiresAt: Date;
  };
}

/** Turns what a device sent when it connected into its identity, or throws to refuse it. */
export type TSocketAuthenticator = (
  handshakeAuth: Record<string, unknown>,
) => Promise<ISocketIdentity>;

interface IRegisterRealtimeOptions {
  io: Server;
  db: TDb;
  authenticate: TSocketAuthenticator;
  /** Shorter waits for tests. The defaults suit a shop. */
  presence?: IPresenceTimes;
}

/**
 * Serves the same live updates on a second server. `io.attach` would replace the first one, so the
 * engine itself is attached. Call it before the server listens.
 */
export function attachLiveUpdates(io: Server, server: HttpServer): void {
  const engine = io.engine as unknown as {
    attach: (server: HttpServer, options: { path: string }) => void;
  };

  engine.attach(server, { path: io.path() });
}

export function getBranchRoom(branchId: string): string {
  return `branch:${branchId}`;
}

function getDeviceRoom(deviceId: string): string {
  return `device:${deviceId}`;
}

function getStaffRoom(staffId: string): string {
  return `staff:${staffId}`;
}

/** The signed-in people of a branch who hold one permission. Some events go only to them. */
function getPermissionRoom(branchId: string, permission: TPermission): string {
  return `perm:${branchId}:${permission}`;
}

/**
 * Who may hear an event beyond the branch room (security review, 29 Dec 2026). A bill or payment
 * carries the dishes, amounts, discounts and who gave them, so it goes only to people who may make
 * bills. A device change goes to the people who manage devices and to that device itself.
 */
function getEventAudience(
  branchId: string,
  event: ILiveEvent,
  entityId: string,
): string[] | null {
  if (/^(bill|payment)\./.test(event.type)) {
    return [getPermissionRoom(branchId, 'bill.create')];
  }

  if (event.type === 'device.changed') {
    return [
      getPermissionRoom(branchId, 'device.manage'),
      getDeviceRoom(entityId),
    ];
  }

  return null;
}

/**
 * Screens that customers or all staff can see. Their limited feeds are not built yet, so until then
 * they get no live events (docs/specs/everyday-live-updates.md).
 */
const NARROW_KINDS: readonly TClientKind[] = ['token_screen', 'kiosk'];

function getNarrowRoom(branchId: string): string {
  return `narrow:${branchId}`;
}

/** Kitchen screens work from kitchen tickets, so they get no bill, with its amounts (decision 186). */
function getKitchenRoom(branchId: string): string {
  return `kitchen:${branchId}`;
}

export type TDeviceDisconnecter = (deviceId: string) => void;

export type TStaffDisconnecter = (staffId: string) => void;

// Set once at start by index.ts, like the event emitter. Until then (and in tests) nothing is cut.
let disconnectDeviceSockets: TDeviceDisconnecter = () => {};
let disconnectStaffSockets: TStaffDisconnecter = () => {};

export function setDeviceDisconnecter(disconnecter: TDeviceDisconnecter): void {
  disconnectDeviceSockets = disconnecter;
}

export function setStaffDisconnecter(disconnecter: TStaffDisconnecter): void {
  disconnectStaffSockets = disconnecter;
}

/** Cuts every live connection of a device at once (a blocked or lost phone). */
export function disconnectDevice(deviceId: string): void {
  disconnectDeviceSockets(deviceId);
}

/** Cuts every live connection a person signed in on (they signed out). */
export function disconnectStaff(staffId: string): void {
  disconnectStaffSockets(staffId);
}

// A timer longer than this overflows setTimeout and fires at once
const MAX_TIMER_MS = 2_147_483_647;

/**
 * Who is in the branch now, each device once. After a Wi-Fi drop the old connection of a device
 * stays in the room until it times out, so the newest one stands for the device.
 */
async function readPresence(
  io: Server,
  branchId: string,
): Promise<IPresenceClient[]> {
  const sockets = await io.in(getBranchRoom(branchId)).fetchSockets();
  const newest = new Map<string, (typeof sockets)[number]>();

  for (const socket of sockets) {
    const { deviceId } = socket.data.identity as ISocketIdentity;
    const key = deviceId ?? socket.id;
    const known = newest.get(key);

    if (!known || socket.data.connectionNo > known.data.connectionNo) {
      newest.set(key, socket);
    }
  }

  return [...newest.values()].map((socket) => {
    const identity = socket.data.identity as ISocketIdentity;

    return { id: socket.id, name: identity.name, kind: identity.kind };
  });
}

/** Sets up the live connection: a room per branch and who is connected. */
export function registerRealtime({
  io,
  db,
  authenticate,
  presence: presenceTimes,
}: IRegisterRealtimeOptions): {
  emitToBranch: TEventEmitter;
  disconnectDevice: TDeviceDisconnecter;
  disconnectStaff: TStaffDisconnecter;
  /** Call before closing, so no list is sent while the devices drop. */
  stop: () => void;
} {
  const presence = createPresenceSender({
    ...presenceTimes,
    readList: (branchId) => readPresence(io, branchId),
    send: (branchId, list) => {
      io.to(getBranchRoom(branchId)).emit(SOCKET_EVENTS.presence, list);
    },
  });
  // Counts connections, not the clock, which can step back after a time sync
  let connectionNo = 0;

  // A device blocked while it was connecting was not yet in its room to be cut, so look again
  async function dropIfBlocked(
    socket: Socket,
    deviceId: string,
  ): Promise<void> {
    try {
      const approved = await db.device.findFirst({
        where: { id: deviceId, status: 'approved', deletedAt: null },
        select: { id: true },
      });

      if (!approved) socket.disconnect(true);
    } catch (error) {
      logger.error('Could not check a device that just connected.', error);
      socket.disconnect(true);
    }
  }

  // The same for a person who signed out while their screen was connecting
  async function dropIfSignedOut(
    socket: Socket,
    { staffId, tokenVersion }: { staffId: string; tokenVersion: number },
  ): Promise<void> {
    try {
      const current = await db.staff.findFirst({
        where: {
          id: staffId,
          tokenVersion,
          status: 'active',
          deletedAt: null,
        },
        select: { id: true },
      });

      if (!current) socket.disconnect(true);
    } catch (error) {
      logger.error('Could not check a person who just connected.', error);
      socket.disconnect(true);
    }
  }

  io.use(async (socket, next) => {
    try {
      socket.data.identity = await authenticate(socket.handshake.auth);
      next();
    } catch {
      // The reason stays off the wire, so a stranger learns nothing
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const identity = socket.data.identity as ISocketIdentity;

    socket.data.connectionNo = ++connectionNo;
    void socket.join(getBranchRoom(identity.branchId));
    if (NARROW_KINDS.includes(identity.kind)) {
      void socket.join(getNarrowRoom(identity.branchId));
    }
    if (identity.kind === 'kitchen') {
      void socket.join(getKitchenRoom(identity.branchId));
    }
    if (identity.deviceId) {
      void socket.join(getDeviceRoom(identity.deviceId));
      void dropIfBlocked(socket, identity.deviceId);
    }

    let tokenEnds: NodeJS.Timeout | undefined;

    if (identity.staff) {
      void socket.join(getStaffRoom(identity.staff.staffId));
      void dropIfSignedOut(socket, identity.staff);
      for (const permission of identity.staff.permissions) {
        void socket.join(getPermissionRoom(identity.branchId, permission));
      }

      // The sign-in token ends: so does the connection, and the screen signs in again
      const msLeft = Math.max(
        0,
        Math.min(identity.staff.expiresAt.getTime() - Date.now(), MAX_TIMER_MS),
      );

      tokenEnds = setTimeout(() => socket.disconnect(true), msLeft);
      tokenEnds.unref();
    }

    socket.on('disconnect', () => {
      clearTimeout(tokenEnds);
      presence.changed(identity.branchId);
    });

    // The last list at once, so the header is not empty while this join settles
    const lastList = presence.getLastList(identity.branchId);

    if (lastList?.length) socket.emit(SOCKET_EVENTS.presence, lastList);

    presence.changed(identity.branchId);
  });

  return {
    emitToBranch: (branchId, event, entityId) => {
      const audience = getEventAudience(branchId, event, entityId);
      // A token screen or kiosk hears nothing, except a change about itself
      const isOwnDevice = event.type === 'device.changed' && audience !== null;
      const skipped = isOwnDevice ? [] : [getNarrowRoom(branchId)];

      if (/^(bill|payment)\./.test(event.type)) {
        skipped.push(getKitchenRoom(branchId));
      }

      io.to(audience ?? getBranchRoom(branchId))
        .except(skipped)
        .emit(SOCKET_EVENTS.event, event);
    },
    disconnectDevice: (deviceId) => {
      io.in(getDeviceRoom(deviceId)).disconnectSockets(true);
    },
    disconnectStaff: (staffId) => {
      io.in(getStaffRoom(staffId)).disconnectSockets(true);
    },
    stop: presence.stop,
  };
}
