import {
  buildErrorBody,
  eventsSinceRequestSchema,
  SOCKET_EVENTS,
  type IPresenceClient,
  type TEventsSinceAck,
} from '@savora/shared';
import type { Server, Socket } from 'socket.io';

import type { TDb } from './db';
import { getEventsSince, type TEventEmitter } from './events';
import { logger } from './logger';

/** Who a connected device is. The sign-in layers (1.4 and 1.5) decide this. */
export interface ISocketIdentity {
  branchId: string;
  deviceId?: string;
  name: string;
  /** Like counter, kitchen, captain or owner. */
  kind: string;
}

/** Turns what a device sent when it connected into its identity, or throws to refuse it. */
export type TSocketAuthenticator = (
  handshakeAuth: Record<string, unknown>,
) => Promise<ISocketIdentity>;

interface IRegisterRealtimeOptions {
  io: Server;
  db: TDb;
  authenticate: TSocketAuthenticator;
}

export function getBranchRoom(branchId: string): string {
  return `branch:${branchId}`;
}

/** Sets up the live connection: a room per branch, catch-up after a drop, and who is connected. */
export function registerRealtime({
  io,
  db,
  authenticate,
}: IRegisterRealtimeOptions): { emitToBranch: TEventEmitter } {
  async function sendPresence(branchId: string): Promise<void> {
    const sockets = await io.in(getBranchRoom(branchId)).fetchSockets();
    const clients: IPresenceClient[] = sockets.map((socket) => {
      const identity = socket.data.identity as ISocketIdentity;

      return { id: socket.id, name: identity.name, kind: identity.kind };
    });

    io.to(getBranchRoom(branchId)).emit(SOCKET_EVENTS.presence, clients);
  }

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

    void socket.join(getBranchRoom(identity.branchId));
    handleEventsSince(socket);

    socket.on('disconnect', () => {
      void sendPresence(identity.branchId);
    });

    void sendPresence(identity.branchId);
  });

  return {
    emitToBranch: (branchId, event) => {
      io.to(getBranchRoom(branchId)).emit(SOCKET_EVENTS.event, event);
    },
  };
}
