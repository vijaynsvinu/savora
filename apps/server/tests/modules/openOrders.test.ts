import {
  DEVICE_TOKEN_HEADER,
  newId,
  SOCKET_EVENTS,
  type IOrder,
  type IOrderSummary,
  type ISignInResponse,
  type TClientKind,
  type TPermission,
} from '@savora/shared';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSocketAuthenticator } from '../../src/lib/deviceAuth';
import { setEventEmitter } from '../../src/lib/events';
import { registerRealtime } from '../../src/lib/realtime';
import { createBranch, createDevice, createStaff } from '../helpers/seed';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  type ITestServer,
  testEnv,
} from '../helpers/testApp';
import { liveAuthFor } from '../helpers/liveAuth';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let cashier: Record<string, string>;
let variantId: string;

async function signIn(
  permissions: TPermission[],
  branch = branchId,
): Promise<Record<string, string>> {
  const device = await createDevice(testDb.db, branch);
  const staff = await createStaff(testDb.db, {
    branchId: branch,
    permissions,
  });
  const headers = {
    'Content-Type': 'application/json',
    [DEVICE_TOKEN_HEADER]: device.secret,
  };
  const response = await fetch(`${server.baseUrl}/api/v1/auth/pin`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ staffId: staff.id, pin: '1234' }),
  });
  const session = (await response.json()) as ISignInResponse;

  return { ...headers, Authorization: `Bearer ${session.token}` };
}

function call(method: string, path: string, body?: object, headers = cashier) {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers,
    body: body && JSON.stringify(body),
  });
}

async function openBill(
  extra: object = {},
  headers = cashier,
): Promise<IOrder> {
  const response = await call(
    'POST',
    '/orders',
    { id: newId(), orderType: 'token', ...extra },
    headers,
  );

  expect(response.status).toBe(201);

  return (await response.json()) as IOrder;
}

const DELIVERY = {
  orderType: 'delivery',
  customerPhone: '9876543210',
  customerName: 'Meena',
  deliveryAddress: '12 Temple Street',
};

function addDish(orderId: string, quantity = 1, headers = cashier) {
  return call(
    'POST',
    `/orders/${orderId}/lines`,
    { lineId: newId(), variantId, quantity },
    headers,
  );
}

const hold = (id: string, headers = cashier) =>
  call('POST', `/orders/${id}/hold`, undefined, headers);

const resume = (id: string, headers = cashier) =>
  call('POST', `/orders/${id}/resume`, undefined, headers);

async function list(query = '', headers = cashier): Promise<IOrderSummary[]> {
  const response = await call('GET', `/orders${query}`, undefined, headers);

  expect(response.status).toBe(200);

  return (await response.json()) as IOrderSummary[];
}

async function errorCode(response: Response): Promise<string> {
  return (await readErrorBody(response)).error.code;
}

async function setStatus(id: string, status: string): Promise<void> {
  await testDb.db.order.update({ where: { id }, data: { status } });
}

async function moves() {
  return Promise.all([
    testDb.db.auditLog.count({
      where: { action: { in: ['order.hold', 'order.resume'] } },
    }),
    testDb.db.event.count({ where: { type: 'bill.updated' } }),
  ]);
}

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  cashier = await signIn(['bill.create', 'bill.edit', 'payment.take']);

  const dish = await testDb.db.menuItem.create({
    data: {
      code: 'D1',
      name: 'Masala Dosa',
      foodType: 'veg',
      category: { create: { name: 'Tiffin' } },
      taxRate: { create: { name: 'GST 5%', rateBp: 500 } },
      station: { create: { branchId, name: 'Kitchen' } },
      variants: {
        create: [{ name: 'Regular', pricePaise: 8000, isDefault: true }],
      },
    },
    include: { variants: true },
  });

  variantId = dish.variants[0]!.id;
  await call('POST', '/shifts', { openingCashPaise: 0 });
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('the open bills list', () => {
  it('shows each running bill, newest first, with its amount', async () => {
    const token = await openBill();
    const delivery = await openBill(DELIVERY);

    await addDish(token.id, 2);
    await hold(token.id);

    const bills = await list('?status=open,held');

    expect(bills.map((bill) => bill.id)).toEqual([delivery.id, token.id]);
    expect(bills[0]).toMatchObject({
      status: 'open',
      customerName: 'Meena',
      totalPaise: 0,
      itemCount: 0,
    });
    expect(bills[1]).toMatchObject({
      status: 'held',
      tokenNo: 1,
      tokenKind: 'eat_here',
      customerName: null,
      totalPaise: 16800,
      itemCount: 2,
      unsentCount: 2,
    });
    expect(JSON.stringify(bills)).not.toMatch(/9876543210|Temple/);
    expect(await list()).toEqual(bills);
    expect((await list('?status=held')).map((bill) => bill.id)).toEqual([
      token.id,
    ]);
  });

  it("leaves out closed, removed and other branches' bills", async () => {
    const billed = await openBill();
    const cancelled = await openBill();
    const removed = await openBill();
    const kept = await openBill();
    const other = await createBranch(testDb.db);
    const elsewhere = await signIn(['bill.create', 'payment.take'], other);

    await call('POST', '/shifts', { openingCashPaise: 0 }, elsewhere);
    await openBill({}, elsewhere);
    await setStatus(billed.id, 'billed');
    await setStatus(cancelled.id, 'cancelled');
    await testDb.db.order.update({
      where: { id: removed.id },
      data: { deletedAt: new Date() },
    });
    // A bill from an earlier shift stays in the strip
    await testDb.db.shift.updateMany({
      where: { branchId },
      data: { closedAt: new Date() },
    });

    expect((await list()).map((bill) => bill.id)).toEqual([kept.id]);
  });

  it.each(['?status=billed', '?status=', '?shift=1'])(
    'refuses %s with 400',
    async (query) => {
      expect((await call('GET', `/orders${query}`)).status).toBe(400);
    },
  );

  it('needs bill.create', async () => {
    const captain = await signIn(['bill.edit']);

    expect((await call('GET', '/orders', undefined, captain)).status).toBe(403);
  });
});

describe('hold and resume', () => {
  it('parks a bill and brings it back, each written once', async () => {
    const bill = await openBill();
    const held = (await (await hold(bill.id)).json()) as IOrder;

    expect(held.status).toBe('held');

    const back = (await (await resume(bill.id)).json()) as IOrder;

    expect(back.status).toBe('open');
    expect(await moves()).toEqual([2, 2]);
  });

  it('CL-10 takes a dish while the bill is held', async () => {
    const bill = await openBill();

    await hold(bill.id);

    expect((await addDish(bill.id)).status).toBe(201);
    expect((await list())[0]).toMatchObject({
      status: 'held',
      totalPaise: 8400,
    });
  });

  it('keeps the table as it is', async () => {
    const area = await testDb.db.diningArea.create({
      data: { branchId, name: 'Hall' },
    });
    const table = await testDb.db.diningTable.create({
      data: {
        branchId,
        areaId: area.id,
        label: 'T1',
        seats: 4,
        shape: 'square',
        x: 0,
        y: 0,
        width: 140,
        height: 110,
      },
    });
    const bill = await openBill({ orderType: 'table', tableId: table.id });
    const before = await testDb.db.diningTable.findUniqueOrThrow({
      where: { id: table.id },
    });

    await hold(bill.id);

    expect(
      await testDb.db.diningTable.findUniqueOrThrow({
        where: { id: table.id },
      }),
    ).toEqual(before);
    expect((await list())[0]!.table).toEqual({ id: table.id, label: 'T1' });
  });

  it.each([
    ['holding a held bill', 'held', hold, 'order.not_open'],
    ['resuming an open bill', 'open', resume, 'order.not_held'],
    ['holding a billed bill', 'billed', hold, 'order.closed'],
    ['resuming a cancelled bill', 'cancelled', resume, 'order.closed'],
  ] as const)('refuses %s', async (_name, status, move, code) => {
    const bill = await openBill();

    await setStatus(bill.id, status);

    const response = await move(bill.id);

    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe(code);
    expect(await moves()).toEqual([0, 0]);
  });

  it("does not reach another branch's bill, and needs bill.edit", async () => {
    const bill = await openBill();
    const elsewhere = await signIn(
      ['bill.edit'],
      await createBranch(testDb.db),
    );
    const viewer = await signIn(['bill.create']);

    expect((await hold(bill.id, elsewhere)).status).toBe(404);
    expect((await hold(bill.id, viewer)).status).toBe(403);
    expect((await resume(bill.id, viewer)).status).toBe(403);
    expect(await moves()).toEqual([0, 0]);
  });

  it('shows the customer only to bill.create', async () => {
    const bill = await openBill(DELIVERY);
    const captain = await signIn(['bill.edit']);
    const held = await hold(bill.id, captain);

    expect(held.status).toBe(200);
    expect(await held.text()).not.toMatch(/9876543210|Meena|Temple/);
  });
});

describe('two devices at once', () => {
  it('CL-01 keeps both dishes added at the same moment', async () => {
    const bill = await openBill();
    const captain = await signIn(['bill.edit']);
    const answers = await Promise.all([
      addDish(bill.id),
      addDish(bill.id, 1, captain),
    ]);

    expect(answers.map((answer) => answer.status)).toEqual([201, 201]);
    expect((await list())[0]).toMatchObject({ itemCount: 2 });
    expect(
      await testDb.db.event.count({ where: { type: 'bill.item_added' } }),
    ).toBe(2);
  });

  it('holds once when two counters tap Hold together', async () => {
    const bill = await openBill();
    const second = await signIn(['bill.edit']);
    const answers = await Promise.all([hold(bill.id), hold(bill.id, second)]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect(await moves()).toEqual([1, 1]);
  });

  it('tells the other screens, without customer details, and not the kitchen', async () => {
    const io = new Server(server.httpServer);
    const realtime = registerRealtime({
      io,
      db: testDb.db,
      authenticate: createSocketAuthenticator(testDb.db, testEnv.JWT_SECRET),
    });
    const clients: Socket[] = [];

    async function listen(kind: TClientKind) {
      const device = await createDevice(testDb.db, branchId, { kind });
      const client = connect(server.baseUrl, {
        auth: await liveAuthFor(server.baseUrl, testDb.db, device),
        reconnection: false,
      });
      const events: { type: string }[] = [];

      clients.push(client);
      client.on(SOCKET_EVENTS.event, (event: { type: string }) =>
        events.push(event),
      );
      await new Promise<void>((resolve) => client.once('connect', resolve));

      return events;
    }

    setEventEmitter(realtime.emitToBranch);

    try {
      const counter = await listen('counter');
      const kitchen = await listen('kitchen');
      const bill = await openBill(DELIVERY);

      await hold(bill.id);

      await vi.waitFor(() =>
        expect(counter.map((event) => event.type)).toEqual([
          'bill.created',
          'bill.updated',
        ]),
      );
      expect(JSON.stringify(counter)).not.toMatch(/9876543210|Meena|Temple/);
      expect(kitchen).toEqual([]);
    } finally {
      for (const client of clients) client.disconnect();
      setEventEmitter(() => {});
      realtime.stop();
      await new Promise<void>((resolve) => io.close(() => resolve()));
    }
  });
});
