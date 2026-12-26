import {
  DEVICE_TOKEN_HEADER,
  MAX_AMOUNT_PAISE,
  type ICurrentShift,
  type IShift,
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

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  cashier = await signIn(['payment.take']);
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

function open(body: object, headers = cashier): Promise<Response> {
  return fetch(`${server.baseUrl}/api/v1/shifts`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

async function current(headers = cashier): Promise<ICurrentShift> {
  const response = await fetch(`${server.baseUrl}/api/v1/shifts/current`, {
    headers,
  });

  return (await response.json()) as ICurrentShift;
}

async function countRows(): Promise<number[]> {
  return Promise.all([
    testDb.db.shift.count(),
    testDb.db.auditLog.count({ where: { action: 'shift.open' } }),
    testDb.db.event.count({ where: { type: 'shift.opened' } }),
  ]);
}

describe('start of shift', () => {
  it('has no shift until one is opened', async () => {
    expect(await current()).toEqual({ shift: null });
  });

  it('opens a shift with the cash in the drawer and the note', async () => {
    const response = await open({
      openingCashPaise: 453_000,
      note: '  Added small notes  ',
    });
    const shift = (await response.json()) as IShift;

    expect(response.status).toBe(201);
    expect(shift.openingCashPaise).toBe(453_000);
    expect(shift.note).toBe('Added small notes');
    expect(shift.openedBy.name).toMatch(/^Staff /);
    expect(await current()).toEqual({ shift });
    expect(await countRows()).toEqual([1, 1, 1]);

    const row = await testDb.db.shift.findUniqueOrThrow({
      where: { id: shift.id },
    });

    expect(row.expectedCashPaise).toBe(453_000);
    expect(row.closedAt).toBeNull();
  });

  it('tells the branch who opened it, without the cash or the note', async () => {
    const response = await open({
      openingCashPaise: 453_000,
      note: 'Counted twice',
    });
    const shift = (await response.json()) as IShift;
    const event = await testDb.db.event.findFirstOrThrow({
      where: { type: 'shift.opened' },
    });

    expect(JSON.parse(event.payload)).toEqual({
      shiftId: shift.id,
      openedByName: shift.openedBy.name,
    });
  });

  it('accepts an empty drawer', async () => {
    expect((await open({ openingCashPaise: 0 })).status).toBe(201);
  });

  it('refuses a second open shift and writes nothing more', async () => {
    await open({ openingCashPaise: 100 });

    const response = await open(
      { openingCashPaise: 200 },
      await signIn(['payment.take']),
    );

    expect(response.status).toBe(409);
    expect((await readErrorBody(response)).error.code).toBe(
      'shift.already_open',
    );
    expect(await countRows()).toEqual([1, 1, 1]);
  });

  it('opens only one when two counters start at the same moment', async () => {
    const other = await signIn(['payment.take']);
    const responses = await Promise.all([
      open({ openingCashPaise: 100 }),
      open({ openingCashPaise: 100 }, other),
    ]);

    expect(responses.map((one) => one.status).sort()).toEqual([201, 409]);
    expect(await countRows()).toEqual([1, 1, 1]);
  });

  it('opens a new shift once the last one is closed', async () => {
    const first = (await (
      await open({ openingCashPaise: 100 })
    ).json()) as IShift;

    await testDb.db.shift.update({
      where: { id: first.id },
      data: { closedAt: new Date() },
    });

    expect(await current()).toEqual({ shift: null });
    expect((await open({ openingCashPaise: 200 })).status).toBe(201);
  });

  it("keeps each branch's shift to itself", async () => {
    await open({ openingCashPaise: 100 });

    const elsewhere = await signIn(
      ['payment.take'],
      await createBranch(testDb.db),
    );

    expect(await current(elsewhere)).toEqual({ shift: null });
    expect((await open({ openingCashPaise: 200 }, elsewhere)).status).toBe(201);
  });

  it.each([
    ['no amount', {}],
    ['a negative amount', { openingCashPaise: -1 }],
    ['part of a paisa', { openingCashPaise: 10.5 }],
    ['too much', { openingCashPaise: MAX_AMOUNT_PAISE + 1 }],
    ['a long note', { openingCashPaise: 1, note: 'x'.repeat(301) }],
  ])('refuses %s with 400', async (_name, body) => {
    expect((await open(body)).status).toBe(400);
    expect(await countRows()).toEqual([0, 0, 0]);
  });

  it('needs payment.take to read or open', async () => {
    const waiter = await signIn(['bill.create']);
    const read = await fetch(`${server.baseUrl}/api/v1/shifts/current`, {
      headers: waiter,
    });

    expect(read.status).toBe(403);
    expect((await open({ openingCashPaise: 100 }, waiter)).status).toBe(403);
    expect(await countRows()).toEqual([0, 0, 0]);
  });
});
