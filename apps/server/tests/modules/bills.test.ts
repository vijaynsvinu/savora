import {
  calculateBillTotals,
  DEVICE_TOKEN_HEADER,
  newId,
  type IBill,
  type IOrder,
  type ISignInResponse,
  type IStaffContext,
  type TPermission,
} from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runInTransaction } from '../../src/lib/transaction';
import { issueBill } from '../../src/modules/bills/bills.service';
import { createBranch, createDevice, createStaff } from '../helpers/seed';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

const EDIT: TPermission[] = [
  'bill.create',
  'bill.edit',
  'bill.discount',
  'payment.take',
];

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let actor: IStaffContext;
let headers: Record<string, string>;
let variantId: string;

async function signIn(permissions: TPermission[], branch = branchId) {
  const device = await createDevice(testDb.db, branch);
  const staff = await createStaff(testDb.db, {
    branchId: branch,
    permissions,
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

  return {
    actor: {
      staffId: staff.id,
      branchId: branch,
      roleId: staff.roleId,
      permissions,
    },
    headers: { ...base, Authorization: `Bearer ${session.token}` },
  };
}

function call(method: string, path: string, body?: object, as = headers) {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers: as,
    body: body && JSON.stringify(body),
  });
}

async function openOrder(...quantities: number[]): Promise<IOrder> {
  const opened = await call('POST', '/orders', {
    id: newId(),
    orderType: 'token',
  });
  let order = (await opened.json()) as IOrder;

  for (const quantity of quantities) {
    const added = await call('POST', `/orders/${order.id}/lines`, {
      lineId: newId(),
      variantId,
      quantity,
    });

    order = (await added.json()) as IOrder;
  }

  return order;
}

const issue = (orderId: string, now?: Date) =>
  runInTransaction(testDb.db, (tx) => issueBill(tx, actor, orderId, now));

const saveSetting = (key: string, value: object) =>
  testDb.db.setting.create({
    data: { branchId, key, value: JSON.stringify(value) },
  });

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  await testDb.db.branch.update({
    where: { id: branchId },
    data: { fssaiNo: '11223344556677' },
  });

  ({ actor, headers } = await signIn(EDIT));

  const dish = await testDb.db.menuItem.create({
    data: {
      code: 'D1',
      name: 'Thali',
      foodType: 'veg',
      category: { create: { name: 'Meals' } },
      taxRate: { create: { name: 'GST 5%', rateBp: 500 } },
      station: { create: { branchId, name: 'Kitchen' } },
      variants: {
        create: [{ name: 'Regular', pricePaise: 9_990, isDefault: true }],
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

describe('issuing a bill', () => {
  it.each([
    ['inclusive', 'none'],
    ['inclusive', 'nearest_rupee'],
    ['exclusive', 'none'],
    ['exclusive', 'nearest_rupee'],
  ] as const)(
    'saves the calculateBillTotals amounts (%s prices, round-off %s)',
    async (priceMode, roundOff) => {
      await saveSetting('tax.setup', {
        gstScheme: 'regular',
        priceMode,
        roundOff,
      });

      const order = await openOrder(3);
      const bill = await issue(order.id);
      const expected = calculateBillTotals({
        lines: [{ unitPricePaise: 9_990, quantity: 3, rateBasisPoints: 500 }],
        priceMode,
        roundOffMode: roundOff,
      });

      expect(bill.totals).toEqual(expected);
      expect(bill.totals.cgstPaise).toBe(bill.totals.sgstPaise);
      expect(
        bill.totals.gstByRate.reduce((sum, rate) => sum + rate.cgstPaise, 0),
      ).toBe(bill.totals.cgstPaise);
    },
  );

  it('numbers 20 bills at once with no gap or repeat', async () => {
    const orders: IOrder[] = [];

    for (let index = 0; index < 20; index += 1) {
      orders.push(await openOrder(1));
    }

    const bills = await Promise.all(orders.map((order) => issue(order.id)));
    const numbers = bills.map((bill) => Number(bill.billNo.split('/').at(-1)));

    expect(numbers.sort((a, b) => a - b)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
  });

  it('gives the number back when the payment fails', async () => {
    const order = await openOrder(1);
    const failed = runInTransaction(testDb.db, async (tx) => {
      await issueBill(tx, actor, order.id);
      throw new Error('payment failed');
    });

    await expect(failed).rejects.toThrow('payment failed');
    expect((await issue(order.id)).billNo).toMatch(/\/00001$/);
  });

  it('starts the GST year on 1 April, and counts a late bill in the day before', async () => {
    const before = await issue(
      (await openOrder(1)).id,
      new Date('2027-03-31T18:00:00Z'),
    );
    // 00:40 in India on 1 April
    const after = await issue(
      (await openOrder(1)).id,
      new Date('2027-03-31T19:10:00Z'),
    );

    expect(before.billNo).toBe('26-27/00001');
    expect(after).toMatchObject({
      billNo: '27-28/00001',
      invoiceDate: '2027-04-01',
      businessDay: '2027-03-31',
    });
  });

  it('says so when the number outgrows its format', async () => {
    await saveSetting('numbering', {
      bill: { prefix: 'ABCD', yearPart: 'date', digits: 4, restart: 'never' },
      kot: { prefix: 'K', restart: 'day' },
    });
    await testDb.db.numberSequence.create({
      data: { branchId, series: 'bill', periodKey: '', lastNumber: 9999 },
    });

    const order = await openOrder(1);

    await expect(issue(order.id)).rejects.toMatchObject({
      code: 'bill.number_too_long',
    });
  });

  it('never restarts the number when set not to', async () => {
    await saveSetting('numbering', {
      bill: {
        prefix: 'MN',
        yearPart: 'none',
        digits: 5,
        restart: 'never',
      },
      kot: { prefix: 'K', restart: 'day' },
    });

    await issue((await openOrder(1)).id, new Date('2027-03-31T06:00:00Z'));

    const next = await issue(
      (await openOrder(1)).id,
      new Date('2027-04-02T06:00:00Z'),
    );
    const saved = await testDb.db.bill.findUniqueOrThrow({
      where: { id: next.id },
    });

    expect(next.billNo).toBe('MN/00002');
    expect(saved.financialYear).toBe('2027-28');
  });

  it('keeps what each discount took off', async () => {
    const order = await openOrder(2, 1);

    await saveSetting('discount.limits', {
      [actor.roleId]: { maxPercentBp: 2000, maxFlatPaise: 10_000 },
    });

    for (const body of [
      { type: 'percent', value: 1000, lineId: order.lines[0]!.id },
      { type: 'flat', value: 500 },
    ]) {
      const response = await call('POST', `/orders/${order.id}/discounts`, {
        id: newId(),
        reason: 'Regular customer',
        ...body,
      });

      expect(response.status).toBe(201);
    }

    const bill = await issue(order.id);
    const saved = await testDb.db.billDiscount.findMany({
      where: { billId: bill.id },
      orderBy: { id: 'asc' },
    });

    expect(saved.map((each) => each.amountPaise)).toEqual([1998, 500]);
    expect(bill.totals.discountPaise).toBe(2498);
  });

  it('refuses a held, empty or already billed order', async () => {
    const held = await openOrder(1);
    const empty = await openOrder();
    const billed = await openOrder(1);

    await call('POST', `/orders/${held.id}/hold`);
    await issue(billed.id);

    await expect(issue(held.id)).rejects.toMatchObject({ code: 'order.held' });
    await expect(issue(empty.id)).rejects.toMatchObject({
      code: 'order.empty',
    });
    await expect(issue(billed.id)).rejects.toMatchObject({
      code: 'order.closed',
    });
  });

  it('refuses a branch with no FSSAI number', async () => {
    const order = await openOrder(1);

    await testDb.db.branch.update({
      where: { id: branchId },
      data: { fssaiNo: null },
    });
    await expect(issue(order.id)).rejects.toMatchObject({
      code: 'branch.fssai_missing',
    });
  });

  it('refuses every edit of a billed order', async () => {
    const order = await openOrder(2);
    const lineId = order.lines[0]!.id;

    await issue(order.id);

    const path = `/orders/${order.id}`;
    const responses = await Promise.all([
      call('POST', `${path}/lines`, {
        lineId: newId(),
        variantId,
        quantity: 1,
      }),
      call('PATCH', `${path}/lines/${lineId}`, { quantity: 1 }),
      call('DELETE', `${path}/lines/${lineId}`),
      call('POST', `${path}/discounts`, {
        id: newId(),
        type: 'flat',
        value: 100,
        reason: 'Late food',
      }),
      call('POST', `${path}/hold`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(409);
    }
  });
});

describe('reading and reprinting a bill', () => {
  const billOne = async () => issue((await openOrder(1)).id);
  const read = async (response: Response) => (await response.json()) as IBill;

  it('gives the bill to its branch only', async () => {
    const bill = await billOne();
    const stranger = await signIn(EDIT, await createBranch(testDb.db));

    expect(await read(await call('GET', `/bills/${bill.id}`))).toEqual(bill);
    expect(
      (await call('GET', `/bills/${bill.id}`, undefined, stranger.headers))
        .status,
    ).toBe(404);
  });

  it('counts one reprint for one request id, and audits it', async () => {
    const bill = await billOne();
    const boss = await signIn([...EDIT, 'bill.reprint']);
    const body = { requestId: newId() };
    const path = `/bills/${bill.id}/reprint`;

    const first = await read(await call('POST', path, body, boss.headers));
    const again = await read(await call('POST', path, body, boss.headers));

    expect([first.printCount, again.printCount]).toEqual([2, 2]);
    expect(
      await testDb.db.auditLog.count({ where: { action: 'bill.reprint' } }),
    ).toBe(1);
  });

  it('needs bill.reprint to reprint', async () => {
    const bill = await billOne();
    const response = await call('POST', `/bills/${bill.id}/reprint`, {
      requestId: newId(),
    });

    expect((await readErrorBody(response)).error.code).toBe('auth.forbidden');
  });
});

describe('printing a pre-bill', () => {
  const preBill = (orderId: string, as = headers) =>
    call('POST', `/orders/${orderId}/pre-bill`, undefined, as);

  // Sending to the kitchen is not built yet (5.1), so the tests mark it sent
  const sendAll = async (orderId: string) => {
    for (const line of await testDb.db.orderLine.findMany({
      where: { orderId },
    })) {
      await testDb.db.orderLine.update({
        where: { id: line.id },
        data: { sentQuantity: line.quantity },
      });
    }
  };

  async function openOrderOfType(body: object): Promise<IOrder> {
    const opened = await call('POST', '/orders', { id: newId(), ...body });
    const { id } = (await opened.json()) as IOrder;
    const added = await call('POST', `/orders/${id}/lines`, {
      lineId: newId(),
      variantId,
      quantity: 2,
    });

    return (await added.json()) as IOrder;
  }

  async function seat() {
    const area = await testDb.db.diningArea.create({
      data: { branchId, name: 'Hall', sortOrder: 1 },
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
    const order = await openOrderOfType({
      orderType: 'table',
      tableId: table.id,
    });

    return { order, tableId: table.id };
  }

  const readTable = (id: string) =>
    testDb.db.diningTable.findUniqueOrThrow({ where: { id } });
  const countStatusEvents = () =>
    testDb.db.event.count({ where: { type: 'table.status' } });
  const countAudits = () =>
    testDb.db.auditLog.count({ where: { action: 'order.pre_bill' } });

  it('refuses dishes not yet sent to the kitchen, and changes nothing', async () => {
    const { order, tableId } = await seat();
    const response = await preBill(order.id);

    expect(response.status).toBe(409);
    expect((await readErrorBody(response)).error.code).toBe(
      'order.unsent_items',
    );
    expect((await readTable(tableId)).status).toBe('ordering');
    expect(await countAudits()).toBe(0);
  });

  it('NU-04: takes no number, turns the table wants_bill and sends table.status once', async () => {
    const { order, tableId } = await seat();

    await sendAll(order.id);

    const before = await countStatusEvents();
    const first = await preBill(order.id);
    const second = await preBill(order.id);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect((await readTable(tableId)).status).toBe('wants_bill');
    expect((await countStatusEvents()) - before).toBe(1);
    expect(await countAudits()).toBe(2);
    expect(await testDb.db.bill.count()).toBe(0);
    expect(
      await testDb.db.numberSequence.count({
        where: { series: 'bill' },
      }),
    ).toBe(0);
  });

  it('keeps a late table late', async () => {
    const { order, tableId } = await seat();

    await sendAll(order.id);
    await testDb.db.diningTable.update({
      where: { id: tableId },
      data: { status: 'late' },
    });
    await preBill(order.id);

    expect((await readTable(tableId)).status).toBe('late');
  });

  it.each([{ orderType: 'token' }, { orderType: 'parcel' }])(
    'touches no table for an unsent $orderType order, and needs no FSSAI number',
    async (body) => {
      const order = await openOrderOfType(body);

      await testDb.db.branch.update({
        where: { id: branchId },
        data: { fssaiNo: null },
      });

      const response = await preBill(order.id);

      expect(response.status).toBe(200);
      expect(await countStatusEvents()).toBe(0);
      expect(await countAudits()).toBe(1);
    },
  );

  it('touches no table for a delivery sent to the kitchen', async () => {
    const order = await openOrderOfType({
      orderType: 'delivery',
      customerPhone: '9800000002',
      customerName: 'Meera',
      deliveryAddress: '1 MG Road',
    });

    await sendAll(order.id);

    expect((await preBill(order.id)).status).toBe(200);
    expect(await countStatusEvents()).toBe(0);
  });

  it('refuses a held, empty or billed order', async () => {
    const held = await openOrder(1);
    const empty = await openOrder();
    const billed = await openOrder(1);

    await sendAll(held.id);
    await sendAll(billed.id);
    await call('POST', `/orders/${held.id}/hold`);
    await issue(billed.id);

    const codes: string[] = [];

    for (const order of [held, empty, billed]) {
      codes.push((await readErrorBody(await preBill(order.id))).error.code);
    }

    expect(codes).toEqual(['order.held', 'order.empty', 'order.closed']);
    expect(await countAudits()).toBe(0);
  });

  it('needs bill.create, in the order branch', async () => {
    const order = await openOrder(1);
    const waiter = await signIn(['bill.edit']);
    const stranger = await signIn(EDIT, await createBranch(testDb.db));

    await sendAll(order.id);

    expect((await preBill(order.id, waiter.headers)).status).toBe(403);
    expect((await preBill(order.id, stranger.headers)).status).toBe(404);
  });

  it('hides the customer from someone without customer.manage', async () => {
    const order = await openOrder(1);

    await sendAll(order.id);
    await testDb.db.order.update({
      where: { id: order.id },
      data: { customerName: 'Meera', customerPhone: '9800000001' },
    });

    const answer = (await (await preBill(order.id)).json()) as IOrder;

    expect(answer.customer).toBeNull();
  });
});
