import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  SOCKET_EVENTS,
  TOKEN_LIFETIME_HOURS,
  type IPresenceClient,
  type TClientKind,
  type TPermission,
} from '@savora/shared';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createSocketAuthenticator } from '../../src/lib/deviceAuth';
import { signStaffToken } from '../../src/lib/jwt';
import { saveAndEmitEvent, setEventEmitter } from '../../src/lib/events';
import {
  disconnectDevice,
  disconnectStaff,
  registerRealtime,
  setDeviceDisconnecter,
  setStaffDisconnecter,
} from '../../src/lib/realtime';
import { runInTransaction } from '../../src/lib/transaction';
import { createDevice, createStaff } from '../helpers/seed';
import { testEnv } from '../helpers/testApp';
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
    authenticate: createSocketAuthenticator(testDb.db, testEnv.JWT_SECRET),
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
  setStaffDisconnecter(() => {});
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

type TTestDevice = Awaited<ReturnType<typeof createDevice>>;

interface ISignInOptions {
  permissions?: TPermission[];
  /** Sign the token as if made this long ago, so it ends sooner. */
  madeMsAgo?: number;
}

/**
 * What a screen sends when it connects: its device secret and, as a staff screen does, the sign-in
 * token of a person who signed in on it with a PIN. A cashier's permissions by default.
 */
async function signedIn(
  device: TTestDevice,
  { permissions = ['bill.create'], madeMsAgo = 0 }: ISignInOptions = {},
): Promise<{ deviceToken: string; token: string; staffId: string }> {
  const staff = await createStaff(testDb.db, {
    branchId: device.request.branchId,
    permissions,
  });
  const { token } = await signStaffToken(
    testEnv.JWT_SECRET,
    {
      staffId: staff.id,
      branchId: staff.branchId,
      roleId: staff.roleId,
      permissions,
      deviceId: device.id,
    },
    new Date(Date.now() - madeMsAgo),
  );

  return { deviceToken: device.secret, token, staffId: staff.id };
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
  permissions,
}: IDeviceToConnect & ISignInOptions): Promise<Socket> {
  const device = await createDevice(testDb.db, branchId, { name, kind });
  const client = connectClient(await signedIn(device, { permissions }));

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
      const client = connectClient(await signedIn(device));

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
    const client = connectClient(await signedIn(device));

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
    const authenticate = createSocketAuthenticator(
      testDb.db,
      testEnv.JWT_SECRET,
    );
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
      auth: await signedIn(device),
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

describe('a person who signs out while their screen connects', () => {
  it('is cut once it has joined', async () => {
    const device = await createDevice(testDb.db, branchA);
    const authenticate = createSocketAuthenticator(
      testDb.db,
      testEnv.JWT_SECRET,
    );
    const server = createServer();
    const other = new Server(server);
    // Signed out after the sign-in check passed, before the screen is in the person\'s room
    const late = registerRealtime({
      io: other,
      db: testDb.db,
      authenticate: async (auth) => {
        const identity = await authenticate(auth);

        await testDb.db.staff.update({
          where: { id: identity.staff!.staffId },
          data: { tokenVersion: { increment: 1 } },
        });

        return identity;
      },
    });

    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );

    const { port } = server.address() as AddressInfo;
    const client = connect(`http://127.0.0.1:${port}`, {
      auth: await signedIn(device),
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
      const client = connectClient(await signedIn(device));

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
      const client = connectClient(await signedIn(device));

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
    const first = connectClient(await signedIn(devices[0]!));

    first.on(SOCKET_EVENTS.presence, (list: IPresenceClient[]) =>
      lists.push(list),
    );
    await waitFor(first, 'connect');

    // Signed in first, so the 19 connections really come at once
    const auths = await Promise.all(
      devices.slice(1).map((device) => signedIn(device)),
    );
    const complete = listWith(first, (names) => names.length === 20);

    for (const auth of auths) connectClient(auth);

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
    const old = connectClient(await signedIn(device));

    await waitFor(old, 'connect');
    await both;

    const newer = listWith(watcher, (names) => names.length === 2);
    const again = connectClient(await signedIn(device));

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
    const late = connectClient(await signedIn(device));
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

// Security review, 29 Dec 2026 (M2): a staff screen hears only what its signed-in person may see
describe('a staff screen with nobody signed in', () => {
  it('is refused without a sign-in token, for the counter, the captain and the owner phone', async () => {
    for (const kind of ['counter', 'captain', 'owner'] as const) {
      const device = await createDevice(testDb.db, branchA, { kind });
      const client = connectClient({ deviceToken: device.secret });

      await expect(
        waitFor<Error>(client, 'connect_error'),
      ).resolves.toMatchObject({ message: 'unauthorized' });
    }
  });

  it('is refused with a token made on another device, or for another branch', async () => {
    const mine = await createDevice(testDb.db, branchA);
    const other = await createDevice(testDb.db, branchA);
    const elsewhere = await createDevice(testDb.db, branchB);
    const fromOther = await signedIn(other);
    const fromElsewhere = await signedIn(elsewhere);

    for (const token of [fromOther.token, fromElsewhere.token, 'nonsense']) {
      const client = connectClient({ deviceToken: mine.secret, token });

      await expect(
        waitFor<Error>(client, 'connect_error'),
      ).resolves.toMatchObject({ message: 'unauthorized' });
    }
  });

  it('is refused once the person signed out (their token version went up)', async () => {
    const device = await createDevice(testDb.db, branchA);
    const auth = await signedIn(device);

    await testDb.db.staff.update({
      where: { id: auth.staffId },
      data: { tokenVersion: { increment: 1 } },
    });

    const client = connectClient(auth);

    await expect(
      waitFor<Error>(client, 'connect_error'),
    ).resolves.toMatchObject({ message: 'unauthorized' });
  });

  it('lets a kitchen screen in with its device secret alone', async () => {
    const device = await createDevice(testDb.db, branchA, { kind: 'kitchen' });
    const client = connectClient({ deviceToken: device.secret });

    await expect(waitFor(client, 'connect')).resolves.toBeUndefined();
  });
});

describe('a signed-in connection', () => {
  it('is cut when the person signs out', async () => {
    const device = await createDevice(testDb.db, branchA);
    const auth = await signedIn(device);
    const client = connectClient(auth);

    await waitFor(client, 'connect');

    const closed = waitFor<string>(client, 'disconnect');

    setStaffDisconnecter(realtime.disconnectStaff);
    disconnectStaff(auth.staffId);

    await expect(closed).resolves.toBe('io server disconnect');
  });

  it('is cut when its sign-in token ends', async () => {
    const device = await createDevice(testDb.db, branchA);
    // Made almost a whole shift ago, so it ends in about half a second
    const auth = await signedIn(device, {
      madeMsAgo: TOKEN_LIFETIME_HOURS * 60 * 60 * 1000 - 1500,
    });
    const client = connectClient(auth);

    await waitFor(client, 'connect');

    await expect(waitFor<string>(client, 'disconnect', 4000)).resolves.toBe(
      'io server disconnect',
    );
  });
});

describe('events by permission', () => {
  async function emit(
    type: 'bill.created' | 'payment.taken' | 'device.changed' | 'menu.changed',
    entityId = 'test',
  ) {
    await runInTransaction(testDb.db, (tx) =>
      saveAndEmitEvent(tx, {
        branchId: branchA,
        type,
        entity: 'test',
        entityId,
        payload: {},
      }),
    );
  }

  it('sends bills and payments only to people who may make bills', async () => {
    const heard: string[] = [];
    const cashier = await connected({
      branchId: branchA,
      permissions: ['bill.create'],
    });
    const viewer = await connected({
      branchId: branchA,
      kind: 'owner',
      permissions: ['report.view'],
    });

    cashier.on(SOCKET_EVENTS.event, (event: { type: string }) =>
      heard.push(`cashier:${event.type}`),
    );
    viewer.on(SOCKET_EVENTS.event, (event: { type: string }) =>
      heard.push(`viewer:${event.type}`),
    );

    await emit('bill.created');
    await emit('payment.taken');
    await emit('menu.changed');
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(heard.sort()).toEqual([
      'cashier:bill.created',
      'cashier:menu.changed',
      'cashier:payment.taken',
      'viewer:menu.changed',
    ]);
  });

  it('sends a device change only to people who manage devices and to that device', async () => {
    const heard: string[] = [];
    const changed = await createDevice(testDb.db, branchA, {
      kind: 'token_screen',
    });
    const itself = connectClient({ deviceToken: changed.secret });

    await waitFor(itself, 'connect');

    const manager = await connected({
      branchId: branchA,
      permissions: ['device.manage'],
    });
    const cashier = await connected({
      branchId: branchA,
      permissions: ['bill.create'],
    });

    for (const [name, client] of [
      ['itself', itself],
      ['manager', manager],
      ['cashier', cashier],
    ] as const) {
      client.on(SOCKET_EVENTS.event, (event: { type: string }) =>
        heard.push(`${name}:${event.type}`),
      );
    }

    await emit('device.changed', changed.id);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(heard.sort()).toEqual([
      'itself:device.changed',
      'manager:device.changed',
    ]);
  });
});
