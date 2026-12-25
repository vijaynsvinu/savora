import {
  buildErrorBody,
  eventsSinceRequestSchema,
  SOCKET_EVENTS,
  type IPresenceClient,
  type TClientKind,
  type TEventsSinceAck,
} from '@savora/shared';
import type { Server, Socket } from 'socket.io';

import type { TDb } from './db';
import { getEventsSince, type TEventEmitter } from './events';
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

export function getBranchRoom(branchId: string): string {
  return `branch:${branchId}`;
}

function getDeviceRoom(deviceId: string): string {
  return `device:${deviceId}`;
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

/** Sets up the live connection: a room per branch, catch-up after a drop, and who is connected. */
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

  function handleEventsSince(socket: Socket): void {
    socket.on(
      SOCKET_EVENTS.eventsSince,
      async (lastSeq: unknown, reply: unknown) => {
        if (typeof reply !== 'function') return;

        const ack = reply as (answer: TEventsSinceAck) => void;
        const parsed = eventsSinceRequestSchema.safeParse(lastSeq);

        if (!parsed.success) {
          ack(
            buildErrorBody(
              'validation.failed',
              'The last event number must be a whole number, 0 or more.',
            ),
          );

          return;
        }

        // A handler of a socket message has no error handler above it, so it answers for itself
        try {
          const identity = socket.data.identity as ISocketIdentity;

          ack(await getEventsSince(db, identity.branchId, parsed.data));
        } catch (error) {
          logger.error('events.since failed.', error);
          ack(buildErrorBody('server.internal', 'Something went wrong.'));
        }
      },
    );
  }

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
    if (identity.deviceId) {
      void socket.join(getDeviceRoom(identity.deviceId));
      void dropIfBlocked(socket, identity.deviceId);
    }
    handleEventsSince(socket);

    socket.on('disconnect', () => presence.changed(identity.branchId));

    // The last list at once, so the header is not empty while this join settles
    const lastList = presence.getLastList(identity.branchId);

    if (lastList?.length) socket.emit(SOCKET_EVENTS.presence, lastList);

    presence.changed(identity.branchId);
  });

  return {
    emitToBranch: (branchId, event) => {
      io.to(getBranchRoom(branchId)).emit(SOCKET_EVENTS.event, event);
    },
    disconnectDevice: (deviceId) => {
      io.in(getDeviceRoom(deviceId)).disconnectSockets(true);
    },
    stop: presence.stop,
  };
}
