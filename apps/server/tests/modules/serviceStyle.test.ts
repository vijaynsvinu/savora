import {
  DEFAULT_SERVICE_STYLE,
  DEVICE_TOKEN_HEADER,
  newId,
  type IOrder,
  type ISignInResponse,
  type ISettings,
  type TOrderType,
  type TServiceStyle,
} from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
let headers: Record<string, string>;
let tableId: string;

async function call(method: string, path: string, body?: object) {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers,
    body: body && JSON.stringify(body),
  });
}

async function signIn(branch: string): Promise<Record<string, string>> {
  const device = await createDevice(testDb.db, branch);
  const staff = await createStaff(testDb.db, {
    branchId: branch,
    permissions: ['bill.create', 'payment.take', 'settings.manage'],
  });
  const base = {
    'Content-Type': 'application/json',
    [DEVICE_TOKEN_HEADER]: device.secret,
  };
  const response = await fetch(`${server.baseUrl}/api/v1/auth/pin`, {
    method: 'POST',
    headers: base,
    body: JSON.stringify({ staffId: staff.id, pin: '1234' }),
  });
  const session = (await response.json()) as ISignInResponse;

  return { ...base, Authorization: `Bearer ${session.token}` };
}

async function createTable(branch: string, label: string): Promise<string> {
  const area = await testDb.db.diningArea.create({
    data: { branchId: branch, name: 'Hall' },
  });
  const table = await testDb.db.diningTable.create({
    data: {
      branchId: branch,
      areaId: area.id,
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

async function save(
  style: TServiceStyle['style'],
  tokens: Partial<TServiceStyle['tokens']> = {},
) {
  const settings = (await (await call('GET', '/settings')).json()) as ISettings;
  const current = settings['service.style'];
  const value = current.value as TServiceStyle;

  return call('PUT', '/settings/service.style', {
    version: current.version,
    value: { style, tokens: { ...value.tokens, ...tokens } },
  });
}

function open(orderType: TOrderType, extra: object = {}, id = newId()) {
  const needs: Partial<Record<TOrderType, object>> = {
    table: { tableId },
    delivery: {
      customerPhone: '9876543210',
      customerName: 'Meena',
      deliveryAddress: '12 Temple Street',
    },
  };

  return call('POST', '/orders', {
    id,
    orderType,
    ...needs[orderType],
    ...extra,
  });
}

async function takeToken(): Promise<number> {
  const response = await open('token');

  expect(response.status).toBe(201);

  return ((await response.json()) as IOrder).tokenNo!;
}

async function errorCode(response: Response): Promise<string> {
  return (await readErrorBody(response)).error.code;
}

async function written() {
  return Promise.all([
    testDb.db.setting.count(),
    testDb.db.auditLog.count({ where: { action: 'setting.save' } }),
    testDb.db.event.count({ where: { type: 'setting.changed' } }),
  ]);
}

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  headers = await signIn(branchId);
  tableId = await createTable(branchId, 'T1');
  await call('POST', '/shifts', { openingCashPaise: 0 });
});

afterEach(async () => {
  vi.useRealTimers();
  await server.close();
  await testDb.cleanup();
});

describe('service style', () => {
  it('offers everything until someone chooses', async () => {
    const settings = (await (
      await call('GET', '/settings')
    ).json()) as ISettings;

    expect(settings['service.style'].value).toEqual(DEFAULT_SERVICE_STYLE);
  });

  it.each([
    ['table', [201, 409, 409, 201]],
    ['counter_token', [409, 201, 201, 201]],
    ['both', [201, 201, 201, 201]],
  ] as const)(
    'takes the bills the %s style offers',
    async (style, expected) => {
      expect((await save(style)).status).toBe(200);

      const statuses = [];

      for (const type of ['table', 'token', 'parcel', 'delivery'] as const) {
        const response = await open(type);

        statuses.push(response.status);

        if (response.status === 409) {
          expect(await errorCode(response)).toBe('service_style.not_allowed');
        }
      }

      expect(statuses).toEqual(expected);
    },
  );

  it('uses no token number for a refused bill', async () => {
    await save('table');
    await open('token');
    await save('both');

    expect(await takeToken()).toBe(1);
  });

  it('keeps tables on while a table bill is open or held', async () => {
    const id = newId();

    await open('table', {}, id);

    for (const status of ['open', 'held']) {
      await testDb.db.order.update({ where: { id }, data: { status } });

      const before = await written();
      const response = await save('counter_token');
      const { error } = await readErrorBody(response);

      expect(response.status).toBe(409);
      expect(error.code).toBe('service_style.open_tables');
      expect(error.details).toEqual({
        orders: [{ orderId: id, tableLabel: 'T1' }],
      });
      expect(await written()).toEqual(before);
    }

    // Tables stay on in these two
    expect((await save('table')).status).toBe(200);

    await testDb.db.order.update({ where: { id }, data: { status: 'billed' } });

    expect((await save('counter_token')).status).toBe(200);
  });

  it("does not mind another branch's table bill", async () => {
    const other = await createBranch(testDb.db);
    const mine = headers;
    const myTable = tableId;

    headers = await signIn(other);
    tableId = await createTable(other, 'T9');
    await call('POST', '/shifts', { openingCashPaise: 0 });
    expect((await open('table')).status).toBe(201);
    headers = mine;
    tableId = myTable;

    expect((await save('counter_token')).status).toBe(200);
  });

  it('answers a table bill already saved after tables are turned off', async () => {
    const id = newId();

    await open('table', {}, id);
    await testDb.db.order.update({ where: { id }, data: { status: 'billed' } });
    await save('counter_token');

    expect((await open('table', {}, id)).status).toBe(200);
  });

  it('starts tokens at the first number, and never goes back', async () => {
    expect(await takeToken()).toBe(1);

    await save('both', { firstNumber: 101 });

    expect(await takeToken()).toBe(101);
    expect(await takeToken()).toBe(102);

    await save('both', { firstNumber: 5 });

    expect(await takeToken()).toBe(103);
  });

  it('gives no number twice when the daily restart is switched', async () => {
    expect(await takeToken()).toBe(1);
    expect(await takeToken()).toBe(2);

    await save('both', { restartDaily: false });

    expect(await takeToken()).toBe(3);

    await save('both', { restartDaily: true });

    expect(await takeToken()).toBe(4);
  });

  it('ignores an old count in the series it switches to', async () => {
    await testDb.db.numberSequence.create({
      data: { branchId, series: 'token', periodKey: '', lastNumber: 5000 },
    });

    // Nothing sold yet today: the first number
    await save('both', { restartDaily: false });

    expect(await takeToken()).toBe(1);

    await testDb.db.numberSequence.updateMany({
      where: { periodKey: '' },
      data: { lastNumber: 5000 },
    });
    await save('both', { restartDaily: true });

    // Today's highest, not the other series
    expect(await takeToken()).toBe(2);
  });

  it.each([
    [true, 1],
    [false, 2],
  ])(
    'on the next day, restart daily %s gives token %i',
    async (daily, next) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-26T06:00:00Z'));
      headers = await signIn(branchId);
      await save('both', { restartDaily: daily });

      expect(await takeToken()).toBe(1);

      vi.setSystemTime(new Date('2026-12-27T06:00:00Z'));
      headers = await signIn(branchId);

      expect(await takeToken()).toBe(next);
    },
  );

  it('saves the guests of a token bill, and takes none on a parcel', async () => {
    const token = await open('token', { guests: 4 });

    expect(((await token.json()) as IOrder).guests).toBe(4);
    expect((await open('parcel', { guests: 4 })).status).toBe(400);
    expect((await open('token', { guests: 0 })).status).toBe(400);
  });

  it('refuses a style it does not know', async () => {
    const response = await save('buffet' as TServiceStyle['style']);

    expect(response.status).toBe(400);
  });
});
