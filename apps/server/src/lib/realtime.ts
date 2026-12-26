import type { Server as HttpServer } from 'node:http';

import {
  SOCKET_EVENTS,
  type IPresenceClient,
  type TClientKind,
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

// Set once at start by index.ts, like the event emitter. Until then (and in tests) nothing is cut.
let disconnectDeviceSockets: TDeviceDisconnecter = () => {};

export function setDeviceDisconnecter(disconnecter: TDeviceDisconnecter): void {
  disconnectDeviceSockets = disconnecter;
}

/** Cuts every live connection of a device at once (a blocked or lost phone). */
export function disconnectDevice(deviceId: string): void {
  disconnectDeviceSockets(deviceId);
}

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

    socket.on('disconnect', () => presence.changed(identity.branchId));

    // The last list at once, so the header is not empty while this join settles
    const lastList = presence.getLastList(identity.branchId);

    if (lastList?.length) socket.emit(SOCKET_EVENTS.presence, lastList);

    presence.changed(identity.branchId);
  });

  return {
    emitToBranch: (branchId, event) => {
      const skipped = [getNarrowRoom(branchId)];

      if (/^(bill|payment)\./.test(event.type)) {
        skipped.push(getKitchenRoom(branchId));
      }

      io.to(getBranchRoom(branchId))
        .except(skipped)
        .emit(SOCKET_EVENTS.event, event);
    },
    disconnectDevice: (deviceId) => {
      io.in(getDeviceRoom(deviceId)).disconnectSockets(true);
    },
    stop: presence.stop,
  };
}
