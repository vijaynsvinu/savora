import {
  DEVICE_TOKEN_HEADER,
  newId,
  SOCKET_EVENTS,
  type IFloorPlanView,
  type IOrder,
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
let areaId: string;
let t1: string;
let t2: string;
let t3: string;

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

async function createTable(
  label: string,
  inArea = areaId,
  inBranch = branchId,
): Promise<string> {
  const table = await testDb.db.diningTable.create({
    data: {
      branchId: inBranch,
      areaId: inArea,
      label,
      seats: 4,
      shape: 'square',
      x: 0,
      y: 0,
      width: 140,
      height: 110,
    },
  });

  return table.id;
}

const seat = (
  tableId: string,
  orderId = newId(),
  guests = 3,
  headers = cashier,
) => call('POST', `/tables/${tableId}/seat`, { orderId, guests }, headers);

/** Moves from the table the bill is at now, unless a stale one is given. */
async function move(
  orderId: string,
  toTableId: string,
  headers = cashier,
  fromTableId?: string,
  requestId = newId(),
) {
  const order = await testDb.db.order.findUnique({ where: { id: orderId } });

  return call(
    'POST',
    `/orders/${orderId}/move`,
    { requestId, fromTableId: fromTableId ?? order?.tableId ?? t1, toTableId },
    headers,
  );
}

async function seated(tableId: string, guests = 3): Promise<IOrder> {
  const response = await seat(tableId, newId(), guests);

  expect(response.status).toBe(201);

  return (await response.json()) as IOrder;
}

async function plan(headers = cashier): Promise<IFloorPlanView> {
  const response = await call('GET', '/tables', undefined, headers);

  expect(response.status).toBe(200);

  return (await response.json()) as IFloorPlanView;
}

async function errorCode(response: Response): Promise<string> {
  return (await readErrorBody(response)).error.code;
}

const readTable = (id: string) =>
  testDb.db.diningTable.findUniqueOrThrow({
    where: { id },
    select: { status: true, currentOrderId: true },
  });

const FREE = { status: 'free', currentOrderId: null };

const countEvents = (type: string) =>
  testDb.db.event.count({ where: { type } });

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  cashier = await signIn([
    'bill.create',
    'bill.edit',
    'payment.take',
    'table.manage',
  ]);

  const area = await testDb.db.diningArea.create({
    data: { branchId, name: 'Main hall', sortOrder: 0 },
  });

  areaId = area.id;
  t1 = await createTable('T1');
  t2 = await createTable('T2');
  t3 = await createTable('T3');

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

describe('the table plan', () => {
  it('shows every table by area, with its bill and the counts', async () => {
    const order = await seated(t2);

    await call('POST', `/orders/${order.id}/lines`, {
      lineId: newId(),
      variantId,
      quantity: 2,
    });

    const view = await plan();

    expect(view.areas).toHaveLength(1);
    expect(view.areas[0]).toMatchObject({ name: 'Main hall' });
    expect(view.areas[0]!.tables.map((table) => table.label)).toEqual([
      'T1',
      'T2',
      'T3',
    ]);
    expect(view.areas[0]!.tables[0]).toMatchObject({
      status: 'free',
      order: null,
    });
    expect(view.areas[0]!.tables[1]).toMatchObject({
      status: 'ordering',
      order: {
        id: order.id,
        guests: 3,
        totalPaise: 16800,
        captainName: order.createdBy.name,
        openedAt: order.createdAt,
      },
    });
    expect(view.counts).toEqual({
      free: 2,
      busy: 1,
      wantsBill: 0,
      late: 0,
      seatsUsed: 3,
      seats: 12,
    });
  });

  it('counts the bills that want paying and the late ones apart', async () => {
    await testDb.db.diningTable.update({
      where: { id: t1 },
      data: { status: 'wants_bill' },
    });
    await testDb.db.diningTable.update({
      where: { id: t2 },
      data: { status: 'late' },
    });
    await testDb.db.diningTable.update({
      where: { id: t3 },
      data: { status: 'food_ready' },
    });

    expect((await plan()).counts).toMatchObject({
      free: 0,
      busy: 1,
      wantsBill: 1,
      late: 1,
    });
  });

  it('leaves out removed tables and other branches', async () => {
    const other = await createBranch(testDb.db);
    const otherArea = await testDb.db.diningArea.create({
      data: { branchId: other, name: 'Elsewhere', sortOrder: 0 },
    });

    await createTable('X1', otherArea.id, other);
    await testDb.db.diningTable.update({
      where: { id: t3 },
      data: { deletedAt: new Date() },
    });

    const view = await plan();

    expect(view.areas.map((area) => area.name)).toEqual(['Main hall']);
    expect(view.areas[0]!.tables.map((table) => table.id)).toEqual([t1, t2]);
    expect(view.counts).toMatchObject({ free: 2, seats: 8 });
  });

  it('needs bill.create', async () => {
    const captain = await signIn(['table.manage']);

    expect((await call('GET', '/tables', undefined, captain)).status).toBe(403);
  });
});

describe('seating a party', () => {
  it('opens the table bill, and sending it again seats once', async () => {
    const orderId = newId();
    const first = await seat(t1, orderId, 2);
    const again = await seat(t1, orderId, 2);

    expect([first.status, again.status]).toEqual([201, 200]);
    expect(await first.json()).toMatchObject({
      id: orderId,
      orderType: 'table',
      guests: 2,
      table: { id: t1, label: 'T1' },
    });
    expect(await readTable(t1)).toEqual({
      status: 'ordering',
      currentOrderId: orderId,
    });
    expect(await countEvents('table.seated')).toBe(1);
  });

  it('CL-03: two seats of one table at once make one order', async () => {
    const answers = await Promise.all([seat(t1), seat(t1)]);
    const statuses = answers.map((answer) => answer.status).sort();

    expect(statuses).toEqual([201, 409]);
    expect(await testDb.db.order.count()).toBe(1);

    const refused = answers.find((answer) => answer.status === 409)!;
    const { error } = await readErrorBody(refused);

    expect(error).toMatchObject({
      code: 'table.occupied',
      details: { orderId: (await readTable(t1)).currentOrderId },
    });
  });

  it('refuses the id of a bill that is not a table bill', async () => {
    const id = newId();

    await call('POST', '/orders', { id, orderType: 'parcel' });

    expect((await seat(t1, id)).status).toBe(409);
    expect(await readTable(t1)).toEqual(FREE);
  });

  it('runs the checks of a new bill', async () => {
    await testDb.db.shift.updateMany({ data: { closedAt: new Date() } });

    const response = await seat(t1);

    expect(await errorCode(response)).toBe('shift.not_open');
    expect(await readTable(t1)).toEqual(FREE);
  });

  it('needs both permissions and a number of guests', async () => {
    const onlyTables = await signIn(['table.manage']);
    const onlyBills = await signIn(['bill.create']);

    expect((await seat(t1, newId(), 2, onlyTables)).status).toBe(403);
    expect((await seat(t1, newId(), 2, onlyBills)).status).toBe(403);
    expect((await seat(t1, newId(), 0)).status).toBe(400);
    expect(await readTable(t1)).toEqual(FREE);
  });
});

describe('moving a party', () => {
  it('takes the bill and the colour along and frees the old table', async () => {
    const order = await seated(t1);

    await testDb.db.diningTable.update({
      where: { id: t1 },
      data: { status: 'eating' },
    });

    const response = await move(order.id, t2);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      table: { id: t2, label: 'T2' },
      guests: 3,
    });
    expect(await readTable(t1)).toEqual(FREE);
    expect(await readTable(t2)).toEqual({
      status: 'eating',
      currentOrderId: order.id,
    });

    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { action: 'order.move' },
    });

    expect(audit.entityId).toBe(order.id);
    expect(audit.before).toContain(t1);
    expect(audit.after).toContain(t2);
    expect((await seat(t1)).status).toBe(201);
  });

  it('refuses a busy table and leaves both as they were', async () => {
    const first = await seated(t1);
    const second = await seated(t2);
    const response = await move(first.id, t2);
    const { error } = await readErrorBody(response);

    expect(response.status).toBe(409);
    expect(error).toMatchObject({
      code: 'table.occupied',
      details: { orderId: second.id },
    });
    expect((await readTable(t1)).currentOrderId).toBe(first.id);
    expect(await countEvents('table.moved')).toBe(0);
  });

  it('lets only one of two parties have the free table', async () => {
    const first = await seated(t1);
    const second = await seated(t2);
    const answers = await Promise.all([
      move(first.id, t3),
      move(second.id, t3),
    ]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);

    const taken = (await readTable(t3)).currentOrderId;
    const left = taken === first.id ? t2 : t1;

    expect([first.id, second.id]).toContain(taken);
    expect((await readTable(left)).currentOrderId).not.toBeNull();
  });

  it('cannot take a table that is being seated at the same moment', async () => {
    const order = await seated(t1);
    const answers = await Promise.all([move(order.id, t2), seat(t2)]);

    expect(answers.filter((answer) => answer.status === 409)).toHaveLength(1);
    expect(await testDb.db.order.count({ where: { tableId: t2 } })).toBe(1);
  });

  it('changes nothing when the same move is sent again', async () => {
    const order = await seated(t1);

    const requestId = newId();

    await move(order.id, t2, cashier, t1, requestId);

    const again = await move(order.id, t2, cashier, t1, requestId);

    expect(again.status).toBe(200);
    expect(await countEvents('table.moved')).toBe(1);
    expect(
      await testDb.db.auditLog.count({ where: { action: 'order.move' } }),
    ).toBe(1);
  });

  it('cannot undo a later move when an old one is sent again', async () => {
    const order = await seated(t1);

    await move(order.id, t2);
    await move(order.id, t3);

    const stale = await move(order.id, t2, cashier, t1);

    expect(await errorCode(stale)).toBe('order.moved');
    expect((await readTable(t3)).currentOrderId).toBe(order.id);
    expect(await readTable(t2)).toEqual(FREE);
  });

  it('does not repeat a move after the party has come back', async () => {
    const order = await seated(t1);
    const requestId = newId();

    await move(order.id, t2, cashier, t1, requestId);
    await move(order.id, t1);

    const late = await move(order.id, t2, cashier, t1, requestId);

    expect(late.status).toBe(200);
    expect(await late.json()).toMatchObject({ table: { id: t1 } });
    expect(await readTable(t2)).toEqual(FREE);
    expect(await countEvents('table.moved')).toBe(2);
  });

  it('moves a held bill', async () => {
    const order = await seated(t1);

    await call('POST', `/orders/${order.id}/hold`);

    expect((await move(order.id, t2)).status).toBe(200);
    expect((await readTable(t2)).currentOrderId).toBe(order.id);
  });

  it('refuses a closed bill and a bill that is not at a table', async () => {
    const order = await seated(t1);
    const response = await call('POST', '/orders', {
      id: newId(),
      orderType: 'parcel',
    });
    const parcel = (await response.json()) as IOrder;

    expect(await errorCode(await move(parcel.id, t2))).toBe('order.no_table');

    await testDb.db.order.update({
      where: { id: order.id },
      data: { status: 'billed' },
    });

    expect(await errorCode(await move(order.id, t2))).toBe('order.closed');
    expect(await readTable(t2)).toEqual(FREE);
  });

  it('does not reach a removed table or another branch', async () => {
    const order = await seated(t1);
    const other = await createBranch(testDb.db);
    const otherArea = await testDb.db.diningArea.create({
      data: { branchId: other, name: 'Elsewhere', sortOrder: 0 },
    });
    const foreign = await createTable('X1', otherArea.id, other);
    const stranger = await signIn(['table.manage'], other);

    await testDb.db.diningTable.update({
      where: { id: t3 },
      data: { deletedAt: new Date() },
    });

    expect((await move(order.id, foreign)).status).toBe(404);
    expect((await move(order.id, t3)).status).toBe(404);
    expect((await move(order.id, t2, stranger)).status).toBe(404);
    expect((await readTable(t1)).currentOrderId).toBe(order.id);
    expect(await readTable(foreign)).toEqual(FREE);
  });

  it('needs table.manage', async () => {
    const order = await seated(t1);
    const onlyBills = await signIn(['bill.create', 'bill.edit']);

    expect((await move(order.id, t2, onlyBills)).status).toBe(403);
  });

  it('tells every other screen, the kitchen too', async () => {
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
      const events: { type: string; payload: unknown }[] = [];

      clients.push(client);
      client.on(
        SOCKET_EVENTS.event,
        (event: { type: string; payload: unknown }) => events.push(event),
      );
      await new Promise<void>((resolve) => client.once('connect', resolve));

      return events;
    }

    setEventEmitter(realtime.emitToBranch);

    try {
      const counter = await listen('counter');
      const kitchen = await listen('kitchen');
      const order = await seated(t1);

      await move(order.id, t2);

      const tableEvents = (events: { type: string }[]) =>
        events
          .map((event) => event.type)
          .filter((type) => type.startsWith('table.'));
      const expected = [
        'table.seated',
        'table.status',
        'table.moved',
        'table.status',
        'table.status',
      ];

      await vi.waitFor(() => expect(tableEvents(counter)).toEqual(expected));
      await vi.waitFor(() => expect(tableEvents(kitchen)).toEqual(expected));
      expect(
        kitchen.find((event) => event.type === 'table.moved')?.payload,
      ).toEqual({
        fromTableId: t1,
        toTableId: t2,
        toTableLabel: 'T2',
        orderId: order.id,
      });
      expect(
        counter
          .filter((event) => event.type === 'table.status')
          .slice(1)
          .map((event) => event.payload),
      ).toEqual([
        { tableId: t1, status: 'free', orderId: null },
        { tableId: t2, status: 'ordering', orderId: order.id },
      ]);
    } finally {
      for (const client of clients) client.disconnect();
      setEventEmitter(() => {});
      realtime.stop();
      await new Promise<void>((resolve) => io.close(() => resolve()));
    }
  });
});
