import {
  DEVICE_TOKEN_HEADER,
  newId,
  type IOrder,
  type ISignInResponse,
  type TPermission,
} from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createBranch, createDevice, createStaff } from '../helpers/seed';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let cashier: Record<string, string>;
let tableId: string;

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

function post(path: string, body: object, headers = cashier) {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function create(body: object, headers = cashier) {
  return post('/orders', { id: newId(), ...body }, headers);
}

async function createdOrder(body: object): Promise<IOrder> {
  const response = await create(body);

  expect(response.status).toBe(201);

  return (await response.json()) as IOrder;
}

async function openShift(headers = cashier): Promise<void> {
  await post('/shifts', { openingCashPaise: 0 }, headers);
}

async function countRows(): Promise<number[]> {
  return Promise.all([
    testDb.db.order.count(),
    testDb.db.auditLog.count({ where: { action: 'order.create' } }),
    testDb.db.event.count({ where: { type: 'bill.created' } }),
  ]);
}

async function errorCode(response: Response): Promise<string> {
  return (await readErrorBody(response)).error.code;
}

const delivery = {
  orderType: 'delivery',
  customerPhone: '9876543210',
  customerName: 'Meena',
  deliveryAddress: '12 Temple Street',
};

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  cashier = await signIn([
    'bill.create',
    'payment.take',
    'table.manage',
    'settings.manage',
  ]);

  const area = await testDb.db.diningArea.create({
    data: { branchId, name: 'Hall' },
  });
  const table = await testDb.db.diningTable.create({
    data: {
      branchId,
      areaId: area.id,
      label: 'T4',
      seats: 4,
      shape: 'square',
      x: 0,
      y: 0,
      width: 140,
      height: 110,
    },
  });

  tableId = table.id;
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('a new bill', () => {
  it('needs an open shift', async () => {
    const response = await create({ orderType: 'token' });

    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe('shift.not_open');
    expect(await countRows()).toEqual([0, 0, 0]);
  });

  it('opens for a table and seats it', async () => {
    await openShift();

    const order = await createdOrder({
      orderType: 'table',
      tableId,
      guests: 3,
    });
    const table = await testDb.db.diningTable.findUniqueOrThrow({
      where: { id: tableId },
    });
    const events = await testDb.db.event.findMany({
      where: { type: { startsWith: 'table.' } },
      orderBy: { seq: 'asc' },
    });

    expect(order).toMatchObject({
      status: 'open',
      table: { id: tableId, label: 'T4' },
      guests: 3,
      tokenNo: null,
      lines: [],
      unsentCount: 0,
    });
    expect(order.totals.totalPaise).toBe(0);
    expect(table.currentOrderId).toBe(order.id);
    expect(table.status).toBe('ordering');
    expect(events.map((event) => JSON.parse(event.payload))).toEqual([
      {
        tableId,
        orderId: order.id,
        guests: 3,
        captainName: order.createdBy.name,
      },
      { tableId, status: 'ordering', orderId: order.id },
    ]);
    expect(await countRows()).toEqual([1, 1, 1]);
  });

  it('gives token and parcel bills numbers from one series', async () => {
    await openShift();

    const token = await createdOrder({ orderType: 'token' });
    const parcel = await createdOrder({ orderType: 'parcel' });

    expect([token.tokenNo, token.tokenKind]).toEqual([1, 'eat_here']);
    expect([parcel.tokenNo, parcel.tokenKind]).toEqual([2, 'parcel']);
  });

  it('starts the token numbers again on another day', async () => {
    await openShift();
    await testDb.db.numberSequence.create({
      data: {
        branchId,
        series: 'token',
        periodKey: '2000-01-01',
        lastNumber: 40,
      },
    });

    expect((await createdOrder({ orderType: 'token' })).tokenNo).toBe(1);
  });

  it('gives twenty bills made at once twenty different numbers', async () => {
    await openShift();

    const orders = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        createdOrder({ orderType: index % 2 ? 'token' : 'parcel' }),
      ),
    );

    expect(orders.map((order) => order.tokenNo!).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
  });

  it('keeps a delivery customer out of the event', async () => {
    await openShift();

    const order = await createdOrder(delivery);
    const event = await testDb.db.event.findFirstOrThrow({
      where: { type: 'bill.created' },
    });

    expect(order.customer).toEqual({
      id: expect.any(String),
      name: 'Meena',
      phone: '9876543210',
    });
    expect(order.deliveryAddress).toBe('12 Temple Street');
    expect(order.tokenNo).toBeNull();
    expect(JSON.parse(event.payload).order.id).toBe(order.id);
    expect(event.payload).not.toMatch(/9876543210|Meena|Temple/);
  });

  it.each([
    ['a table bill without a table', { orderType: 'table' }],
    ['a table on a token bill', { orderType: 'token', tableId: newId() }],
    ['a delivery without the phone', { ...delivery, customerPhone: undefined }],
    ['a delivery without the name', { ...delivery, customerName: ' ' }],
    ['a delivery without the address', { ...delivery, deliveryAddress: '' }],
    ['a wrong order type', { orderType: 'takeaway' }],
  ])('refuses %s with 400', async (_name, body) => {
    await openShift();

    expect((await create(body)).status).toBe(400);
    expect(await countRows()).toEqual([0, 0, 0]);
  });

  it('refuses a table that has a bill, and says which', async () => {
    await openShift();

    const first = await createdOrder({ orderType: 'table', tableId });
    const response = await create({ orderType: 'table', tableId });

    expect(response.status).toBe(409);
    expect((await readErrorBody(response)).error).toMatchObject({
      code: 'table.occupied',
      details: { orderId: first.id },
    });
    expect(await countRows()).toEqual([1, 1, 1]);
  });

  it('gives a table to only one of two bills made at once', async () => {
    await openShift();

    const responses = await Promise.all([
      create({ orderType: 'table', tableId }),
      create({ orderType: 'table', tableId }),
    ]);

    expect(responses.map((one) => one.status).sort()).toEqual([201, 409]);
    expect(await countRows()).toEqual([1, 1, 1]);
  });

  it('saves a bill once when it is sent twice, even after the shift closed', async () => {
    await openShift();

    const body = { id: newId(), orderType: 'table', tableId };
    const first = await post('/orders', body);

    await testDb.db.shift.updateMany({ data: { closedAt: new Date() } });

    const again = await post('/orders', body);

    expect([first.status, again.status]).toEqual([201, 200]);
    expect(await again.json()).toEqual(await first.json());
    expect(await countRows()).toEqual([1, 1, 1]);
  });

  it('does not reach into another branch', async () => {
    await openShift();

    const order = await createdOrder({ orderType: 'token' });
    const other = await createBranch(testDb.db);
    const elsewhere = await signIn(['bill.create', 'payment.take'], other);

    await openShift(elsewhere);

    const reused = await post(
      '/orders',
      { id: order.id, orderType: 'token' },
      elsewhere,
    );
    const read = await fetch(`${server.baseUrl}/api/v1/orders/${order.id}`, {
      headers: elsewhere,
    });
    const table = await create({ orderType: 'table', tableId }, elsewhere);

    expect(await errorCode(reused)).toBe('request.id_reused');
    expect(read.status).toBe(404);
    expect(table.status).toBe(404);
  });

  it('can be read again', async () => {
    await openShift();

    const order = await createdOrder(delivery);
    const response = await fetch(
      `${server.baseUrl}/api/v1/orders/${order.id}`,
      { headers: cashier },
    );

    expect(await response.json()).toEqual(order);
  });

  it('keeps the floor plan editor from removing the table', async () => {
    await openShift();
    await createdOrder({ orderType: 'table', tableId });

    const response = await fetch(`${server.baseUrl}/api/v1/floor-plan`, {
      method: 'PUT',
      headers: cashier,
      body: JSON.stringify({ version: 0, areas: [] }),
    });

    expect(await errorCode(response)).toBe('table.in_use');
  });

  it('needs bill.create', async () => {
    await openShift();

    const cook = await signIn(['kot.view']);
    const read = await fetch(`${server.baseUrl}/api/v1/orders/${newId()}`, {
      headers: cook,
    });

    expect((await create({ orderType: 'token' }, cook)).status).toBe(403);
    expect(read.status).toBe(403);
  });
});
