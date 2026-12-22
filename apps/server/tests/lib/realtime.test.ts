import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  SOCKET_EVENTS,
  type IPresenceClient,
  type TEventsSinceAck,
} from '@savora/shared';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createDevSocketAuthenticator } from '../../src/lib/devSocketAuth';
import { saveAndEmitEvent, setEventEmitter } from '../../src/lib/events';
import { registerRealtime } from '../../src/lib/realtime';
import { runInTransaction } from '../../src/lib/transaction';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let httpServer: HttpServer;
let io: Server;
let url: string;
let branchA: string;
let branchB: string;
const clients: Socket[] = [];

async function createBranch(): Promise<string> {
  const business = await testDb.db.business.create({ data: { name: 'Hotel' } });
  const branch = await testDb.db.branch.create({
    data: {
      businessId: business.id,
      name: 'Main',
      code: Math.random().toString(36).slice(2, 8),
    },
  });

  return branch.id;
}

beforeAll(async () => {
  testDb = await createTestDb();
  branchA = await createBranch();
  branchB = await createBranch();

  httpServer = createServer();
  io = new Server(httpServer);

  const realtime = registerRealtime({
    io,
    db: testDb.db,
    authenticate: createDevSocketAuthenticator(testDb.db, 'test'),
  });

  setEventEmitter(realtime.emitToBranch);

  await new Promise<void>((resolve) =>
    httpServer.listen(0, '127.0.0.1', resolve),
  );
  url = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(() => {
  for (const client of clients.splice(0)) client.disconnect();
});

afterAll(async () => {
  setEventEmitter(() => {});
  await new Promise<void>((resolve) => io.close(() => resolve()));
  await testDb.cleanup();
});

function connectClient(auth: Record<string, unknown>): Socket {
  const client = connect(url, { auth, reconnection: false });

  clients.push(client);

  return client;
}

function waitFor<T>(socket: Socket, eventName: string, ms = 1000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`No "${eventName}" in ${ms}ms`)),
      ms,
    );

    socket.once(eventName, (value: T) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

async function connected(auth: Record<string, unknown>): Promise<Socket> {
  const client = connectClient(auth);

  await waitFor(client, 'connect');

  return client;
}

function askSince(socket: Socket, lastSeq: unknown): Promise<TEventsSinceAck> {
  return socket.timeout(1000).emitWithAck(SOCKET_EVENTS.eventsSince, lastSeq);
}

describe('connecting', () => {
  it('refuses a device that sends no branch, or an unknown one', async () => {
    const noBranch = connectClient({});
    const unknown = connectClient({ branchId: 'missing' });

    await expect(
      waitFor<Error>(noBranch, 'connect_error'),
    ).resolves.toMatchObject({ message: 'unauthorized' });
    await expect(
      waitFor<Error>(unknown, 'connect_error'),
    ).resolves.toMatchObject({ message: 'unauthorized' });
  });

  it('refuses a kind that is not in the list', async () => {
    const client = connectClient({ branchId: branchA, kind: 'toaster' });

    await expect(
      waitFor<Error>(client, 'connect_error'),
    ).resolves.toMatchObject({ message: 'unauthorized' });
  });

  it('refuses the temporary sign-in in production', async () => {
    const authenticate = createDevSocketAuthenticator(testDb.db, 'production');

    await expect(authenticate({ branchId: branchA })).rejects.toThrow();
  });
});

describe('live events', () => {
  it('reaches the devices of the branch and no other branch', async () => {
    const counter = await connected({ branchId: branchA, name: 'Counter' });
    const kitchen = await connected({ branchId: branchA, name: 'Kitchen' });
    const otherBranch = await connected({ branchId: branchB, name: 'Other' });
    const received: unknown[] = [];

    otherBranch.on(SOCKET_EVENTS.event, (event) => received.push(event));

    const counterGot = waitFor<{ type: string; payload: unknown }>(
      counter,
      SOCKET_EVENTS.event,
    );
    const kitchenGot = waitFor<{ type: string }>(kitchen, SOCKET_EVENTS.event);

    await runInTransaction(testDb.db, (tx) =>
      saveAndEmitEvent(tx, {
        branchId: branchA,
        type: 'kot.created',
        entity: 'kot',
        entityId: 'k1',
        payload: { kotNo: 118 },
      }),
    );

    expect(await counterGot).toMatchObject({
      type: 'kot.created',
      payload: { kotNo: 118 },
    });
    expect(await kitchenGot).toMatchObject({ type: 'kot.created' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(received).toHaveLength(0);
  });
});

describe('events.since', () => {
  it('gives a device the events it missed', async () => {
    const branchId = await createBranch();
    const first = await runInTransaction(testDb.db, (tx) =>
      saveAndEmitEvent(tx, {
        branchId,
        type: 'bill.created',
        entity: 'bill',
        entityId: 'b1',
        payload: {},
      }),
    );
    const second = await runInTransaction(testDb.db, (tx) =>
      saveAndEmitEvent(tx, {
        branchId,
        type: 'bill.item_added',
        entity: 'bill',
        entityId: 'b1',
        payload: {},
      }),
    );
    const device = await connected({ branchId });
    const reply = await askSince(device, first.seq);

    expect(reply).toMatchObject({ hasMore: false, latestSeq: second.seq });
    expect('events' in reply && reply.events.map((e) => e.seq)).toEqual([
      second.seq,
    ]);
  });

  it('answers a wrong last number with the shared error body', async () => {
    const device = await connected({ branchId: branchA });

    for (const bad of [-1, 1.5, 'x', null]) {
      expect(await askSince(device, bad)).toEqual({
        error: {
          code: 'validation.failed',
          message: 'The last event number must be a whole number, 0 or more.',
        },
      });
    }
  });

  it('does not crash when the device sends no answer function', async () => {
    const device = await connected({ branchId: branchA });

    device.emit(SOCKET_EVENTS.eventsSince, 0);

    expect(await askSince(device, 0)).toHaveProperty('events');
  });
});

describe('presence', () => {
  it('tells everyone in the branch who is connected, and updates on leaving', async () => {
    const branchId = await createBranch();
    const counter = await connected({
      branchId,
      name: 'Counter 1',
      kind: 'counter',
    });
    const firstList = waitFor<IPresenceClient[]>(
      counter,
      SOCKET_EVENTS.presence,
    );
    const captain = await connected({
      branchId,
      name: 'Imran',
      kind: 'captain',
    });

    // The counter hears about the captain joining
    let list = await firstList;

    while (list.length < 2) {
      list = await waitFor<IPresenceClient[]>(counter, SOCKET_EVENTS.presence);
    }

    expect(list.map((client) => client.name).sort()).toEqual([
      'Counter 1',
      'Imran',
    ]);
    expect(list.find((client) => client.name === 'Imran')?.kind).toBe(
      'captain',
    );

    const afterLeave = waitFor<IPresenceClient[]>(
      counter,
      SOCKET_EVENTS.presence,
    );

    captain.disconnect();

    expect((await afterLeave).map((client) => client.name)).toEqual([
      'Counter 1',
    ]);
  });

  it('does not show a device of another branch', async () => {
    const branchId = await createBranch();
    const other = await createBranch();
    const device = await connected({ branchId, name: 'Mine' });
    const seen: IPresenceClient[][] = [];

    device.on(SOCKET_EVENTS.presence, (list: IPresenceClient[]) =>
      seen.push(list),
    );
    await connected({ branchId: other, name: 'Stranger' });
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(seen.flat().map((client) => client.name)).not.toContain('Stranger');
  });
});
