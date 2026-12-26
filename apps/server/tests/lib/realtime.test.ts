import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  SOCKET_EVENTS,
  type IPresenceClient,
  type TClientKind,
} from '@savora/shared';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createSocketAuthenticator } from '../../src/lib/deviceAuth';
import { saveAndEmitEvent, setEventEmitter } from '../../src/lib/events';
import {
  disconnectDevice,
  registerRealtime,
  setDeviceDisconnecter,
} from '../../src/lib/realtime';
import { runInTransaction } from '../../src/lib/transaction';
import { createDevice } from '../helpers/seed';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let httpServer: HttpServer;
let io: Server;
let url: string;
let realtime: ReturnType<typeof registerRealtime>;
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

  realtime = registerRealtime({
    io,
    db: testDb.db,
    authenticate: createSocketAuthenticator(testDb.db),
    presence: { quietMs: 50, maxWaitMs: 250 },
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
  setDeviceDisconnecter(() => {});
  realtime.stop();
  await new Promise<void>((resolve) => io.close(() => resolve()));
  await testDb.cleanup();
});

function connectClient(auth: Record<string, unknown>): Socket {
  const client = connect(url, { auth, reconnection: false });

  clients.push(client);

  return client;
}

function waitFor<T>(socket: Socket, eventName: string, ms = 3000): Promise<T> {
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

// The first presence list that passes; an older remembered one may come before it
function listWith(
  socket: Socket,
  passes: (names: string[]) => boolean,
): Promise<IPresenceClient[]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No such list')), 2000);
    const check = (list: IPresenceClient[]) => {
      if (!passes(list.map((entry) => entry.name))) return;

      clearTimeout(timer);
      socket.off(SOCKET_EVENTS.presence, check);
      resolve(list);
    };

    socket.on(SOCKET_EVENTS.presence, check);
  });
}

interface IDeviceToConnect {
  branchId: string;
  name?: string;
  kind?: TClientKind;
}

// A paired, approved device that connects with its secret, as a real screen does
async function connected({
  branchId,
  name,
  kind,
}: IDeviceToConnect): Promise<Socket> {
  const device = await createDevice(testDb.db, branchId, { name, kind });
  const client = connectClient({ deviceToken: device.secret });

  await waitFor(client, 'connect');

  return client;
}

describe('connecting', () => {
  it('refuses a connection with no secret or an unknown one', async () => {
    const none = connectClient({});
    const unknown = connectClient({ deviceToken: 'not-a-real-secret' });
    // What a device used to send before pairing existed: the branch alone no longer opens anything
    const branchOnly = connectClient({ branchId: branchA, kind: 'counter' });

    for (const client of [none, unknown, branchOnly]) {
      await expect(
        waitFor<Error>(client, 'connect_error'),
      ).resolves.toMatchObject({ message: 'unauthorized' });
    }
  });

  it('refuses a device that is waiting for approval or blocked', async () => {
    for (const status of ['pending', 'blocked'] as const) {
      const device = await createDevice(testDb.db, branchA, { status });
      const client = connectClient({ deviceToken: device.secret });

      await expect(
        waitFor<Error>(client, 'connect_error'),
      ).resolves.toMatchObject({ message: 'unauthorized' });
    }
  });

  it('takes the branch, name and kind from the device, not from what it says', async () => {
    const device = await createDevice(testDb.db, branchA, {
      name: 'Kitchen TV',
      kind: 'kitchen',
    });
    const client = connectClient({
      deviceToken: device.secret,
      branchId: branchB,
      name: 'Liar',
      kind: 'owner',
    });
    const list = await listWith(client, (names) =>
      names.includes('Kitchen TV'),
    );

    expect(list.map((entry) => [entry.name, entry.kind])).toContainEqual([
      'Kitchen TV',
      'kitchen',
    ]);
  });

  it('cuts a device the moment it is blocked', async () => {
    const device = await createDevice(testDb.db, branchA);
    const client = connectClient({ deviceToken: device.secret });

    await waitFor(client, 'connect');

    const closed = waitFor<string>(client, 'disconnect');

    setDeviceDisconnecter(realtime.disconnectDevice);
    disconnectDevice(device.id);

    await expect(closed).resolves.toBeDefined();
  });
});

describe('a device blocked while it connects', () => {
  it('is cut once it has joined', async () => {
    const device = await createDevice(testDb.db, branchA);
    const authenticate = createSocketAuthenticator(testDb.db);
    const server = createServer();
    const other = new Server(server);
    // Blocked after the sign-in check passed, before the device is in its room
    const late = registerRealtime({
      io: other,
      db: testDb.db,
      authenticate: async (auth) => {
        const identity = await authenticate(auth);

        await testDb.db.device.update({
          where: { id: device.id },
          data: { status: 'blocked' },
        });

        return identity;
      },
    });

    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );

    const { port } = server.address() as AddressInfo;
    const client = connect(`http://127.0.0.1:${port}`, {
      auth: { deviceToken: device.secret },
      reconnection: false,
    });

    try {
      await expect(waitFor<string>(client, 'disconnect')).resolves.toBe(
        'io server disconnect',
      );
    } finally {
      client.disconnect();
      late.stop();
      await new Promise<void>((resolve) => other.close(() => resolve()));
    }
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

describe('a token screen and a check-in kiosk', () => {
  it('get no live events until their own feeds are built', async () => {
    const heard: string[] = [];

    for (const kind of ['counter', 'token_screen', 'kiosk'] as const) {
      const device = await createDevice(testDb.db, branchA, { kind });
      const client = connectClient({ deviceToken: device.secret });

      await waitFor(client, 'connect');
      client.on(SOCKET_EVENTS.event, (event: { type: string }) =>
        heard.push(`${kind}:${event.type}`),
      );
    }

    for (const type of [
      'bill.created',
      'table.seated',
      'menu.changed',
    ] as const) {
      await runInTransaction(testDb.db, (tx) =>
        saveAndEmitEvent(tx, {
          branchId: branchA,
          type,
          entity: 'test',
          entityId: 'test',
          payload: {},
        }),
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(heard.sort()).toEqual([
      'counter:bill.created',
      'counter:menu.changed',
      'counter:table.seated',
    ]);
  });
});

describe('bill events', () => {
  it('reach the counter and the captain, but not the kitchen screen', async () => {
    const heard: string[] = [];

    for (const kind of ['counter', 'captain', 'kitchen'] as const) {
      const device = await createDevice(testDb.db, branchA, { kind });
      const client = connectClient({ deviceToken: device.secret });

      await waitFor(client, 'connect');
      client.on(SOCKET_EVENTS.event, (event: { type: string }) =>
        heard.push(`${kind}:${event.type}`),
      );
    }

    for (const type of ['bill.item_added', 'table.moved'] as const) {
      await runInTransaction(testDb.db, (tx) =>
        saveAndEmitEvent(tx, {
          branchId: branchA,
          type,
          entity: 'test',
          entityId: 'test',
          payload: {},
        }),
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(heard.sort()).toEqual([
      'captain:bill.item_added',
      'captain:table.moved',
      'counter:bill.item_added',
      'counter:table.moved',
      'kitchen:table.moved',
    ]);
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
    const joined = listWith(counter, (names) => names.length === 2);
    const captain = await connected({
      branchId,
      name: 'Imran',
      kind: 'captain',
    });
    const list = await joined;

    expect(list.map((client) => client.name).sort()).toEqual([
      'Counter 1',
      'Imran',
    ]);
    expect(list.find((client) => client.name === 'Imran')?.kind).toBe(
      'captain',
    );

    const afterLeave = listWith(counter, (names) => names.length === 1);

    captain.disconnect();

    expect((await afterLeave).map((client) => client.name)).toEqual([
      'Counter 1',
    ]);
  });

  it('sends far fewer lists than joins when many devices come at once, the last one complete', async () => {
    const branchId = await createBranch();
    const devices = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        createDevice(testDb.db, branchId, { name: `Phone ${index}` }),
      ),
    );
    const lists: IPresenceClient[][] = [];
    const first = connectClient({ deviceToken: devices[0]!.secret });

    first.on(SOCKET_EVENTS.presence, (list: IPresenceClient[]) =>
      lists.push(list),
    );
    await waitFor(first, 'connect');

    const complete = listWith(first, (names) => names.length === 20);

    for (const device of devices.slice(1)) {
      connectClient({ deviceToken: device.secret });
    }

    await complete;
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(lists.length).toBeLessThan(10);
    expect(lists.at(-1)).toHaveLength(20);
  });

  it('shows a device once when its old connection is still there', async () => {
    const branchId = await createBranch();
    const device = await createDevice(testDb.db, branchId, { name: 'Phone' });
    const watcher = await connected({ branchId, name: 'Watcher' });
    const both = listWith(watcher, (names) => names.length === 2);
    const old = connectClient({ deviceToken: device.secret });

    await waitFor(old, 'connect');
    await both;

    const newer = listWith(watcher, (names) => names.length === 2);
    const again = connectClient({ deviceToken: device.secret });

    await waitFor(again, 'connect');

    const list = await newer;

    // The newest connection stands for the device
    expect(list.map((entry) => entry.id)).toContain(again.id);
    expect(list.map((entry) => entry.id)).not.toContain(old.id);

    expect(list.map((entry) => entry.name).sort()).toEqual([
      'Phone',
      'Watcher',
    ]);
  });

  it('gives a device that connects the last list at once', async () => {
    const branchId = await createBranch();
    const first = await connected({ branchId, name: 'First' });

    await new Promise((resolve) => setTimeout(resolve, 150));

    const device = await createDevice(testDb.db, branchId, { name: 'Late' });
    const late = connectClient({ deviceToken: device.secret });
    const list = await waitFor<IPresenceClient[]>(late, SOCKET_EVENTS.presence);

    expect(list.map((entry) => entry.name)).toEqual(['First']);
    expect(first.connected).toBe(true);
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
