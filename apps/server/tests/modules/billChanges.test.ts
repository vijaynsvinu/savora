import {
  DEVICE_TOKEN_HEADER,
  newId,
  type IBill,
  type IOrder,
  type ICancelBillResult,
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

const PAY: TPermission[] = [
  'bill.create',
  'bill.edit',
  'bill.discount',
  'payment.take',
];

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let headers: Record<string, string>;
let variantId: string;

async function signIn(permissions: TPermission[], branch = branchId) {
  const device = await createDevice(testDb.db, branch, { name: 'Counter 2' });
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
    ...base,
    Authorization: `Bearer ${session.token}`,
    staffId: staff.id,
  };
}

function call(method: string, path: string, body?: object, as = headers) {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers: as,
    body: body && JSON.stringify(body),
  });
}

async function openOrder(quantity = 1, body: object = {}): Promise<IOrder> {
  const opened = await call('POST', '/orders', {
    id: newId(),
    orderType: 'token',
    ...body,
  });
  const { id } = (await opened.json()) as IOrder;
  const added = await call('POST', `/orders/${id}/lines`, {
    lineId: newId(),
    variantId,
    quantity,
  });

  return (await added.json()) as IOrder;
}

/** A cash payment of the whole total, unless told otherwise. */
const payment = (order: IOrder, changes: object = {}) => ({
  paymentId: newId(),
  payments: [{ method: 'cash', amountPaise: order.totals.totalPaise }],
  expectedTotalPaise: order.totals.totalPaise,
  print: true,
  sendWhatsApp: false,
  ...changes,
});

const pay = (order: IOrder, body: object = payment(order), as = headers) =>
  call('POST', `/orders/${order.id}/pay`, body, as);

const readBill = async (response: Response) => (await response.json()) as IBill;
const readCode = async (response: Response) =>
  (await readErrorBody(response)).error.code;

const readShift = () => testDb.db.shift.findFirstOrThrow();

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
  const order = await openOrder(1, { orderType: 'table', tableId: table.id });

  return { order, tableId: table.id };
}

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  await testDb.db.branch.update({
    where: { id: branchId },
    data: { fssaiNo: '11223344556677' },
  });
  headers = await signIn(PAY);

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
  await call('POST', '/shifts', { openingCashPaise: 50_000 });
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

let manager: Record<string, string>;

const cancelBody = (changes: object = {}) => ({
  requestId: newId(),
  reason: 'Wrong item entered',
  copy: false,
  ...changes,
});

const approved = () => ({
  approverStaffId: manager.staffId,
  approverPin: '1234',
});

const cancel = (bill: IBill, body: object = cancelBody(), as = manager) =>
  call('POST', `/bills/${bill.id}/cancel`, body, as);

const readResult = async (response: Response) =>
  (await response.json()) as ICancelBillResult;

async function payNew(quantity = 1, body: object = {}, changes: object = {}) {
  const order = await openOrder(quantity, body);

  return readBill(await pay(order, payment(order, changes)));
}

async function sendAll(orderId: string) {
  const lines = await testDb.db.orderLine.findMany({ where: { orderId } });

  for (const line of lines) {
    await testDb.db.orderLine.update({
      where: { id: line.id },
      data: { sentQuantity: line.quantity },
    });
  }
}

const countEvents = (type: string) =>
  testDb.db.event.count({ where: { type } });

describe('cancelling a paid bill', () => {
  beforeEach(async () => {
    manager = await signIn(['bill.edit', 'bill.create', 'bill.cancel']);
  });

  it('PM-06: cancels a bill of an earlier day, and audits it', async () => {
    const bill = await payNew();

    await testDb.db.bill.update({
      where: { id: bill.id },
      data: { businessDay: '2026-01-01' },
    });

    expect((await cancel(bill)).status).toBe(200);
    expect(
      await testDb.db.auditLog.count({ where: { action: 'bill.cancel' } }),
    ).toBe(1);
  });

  it('needs bill.create to copy', async () => {
    const bill = await payNew();
    const editor = await signIn(['bill.edit', 'bill.cancel']);
    const response = await cancel(
      bill,
      cancelBody({ copy: true, newOrderId: newId() }),
      editor,
    );

    expect(response.status).toBe(403);
  });

  it('keeps the number and totals, gives the cash back and writes one audit row', async () => {
    const bill = await payNew();
    const response = await cancel(bill);
    const { bill: cancelled, copy } = await readResult(response);

    expect(response.status).toBe(200);
    expect(copy).toBeNull();
    expect(cancelled).toMatchObject({
      billNo: bill.billNo,
      status: 'cancelled',
      cancelReason: 'Wrong item entered',
      totals: { totalPaise: bill.totals.totalPaise },
    });
    expect((await readShift()).expectedCashPaise).toBe(50_000);
    expect(
      await testDb.db.auditLog.findMany({ where: { action: 'bill.cancel' } }),
    ).toHaveLength(1);
    expect(await countEvents('bill.cancelled')).toBe(1);
  });

  it('takes back only the cash part of a split payment', async () => {
    const order = await openOrder(3);
    const upiPaise = order.totals.totalPaise - 20_000;
    const bill = await readBill(
      await pay(
        order,
        payment(order, {
          payments: [
            { method: 'cash', amountPaise: 20_000 },
            { method: 'upi', amountPaise: upiPaise },
          ],
        }),
      ),
    );

    await cancel(bill);

    expect((await readShift()).expectedCashPaise).toBe(50_000);
  });

  it("PM-05: gives the cash of a closed shift's bill back from the current one", async () => {
    const bill = await payNew();
    const old = await readShift();

    await testDb.db.shift.update({
      where: { id: old.id },
      data: { closedAt: new Date() },
    });
    await call('POST', '/shifts', { openingCashPaise: 30_000 });
    await cancel(bill);

    const shifts = await testDb.db.shift.findMany({ orderBy: { id: 'asc' } });

    expect(shifts.map((each) => each.expectedCashPaise)).toEqual([
      old.expectedCashPaise,
      30_000 - bill.totals.totalPaise,
    ]);
  });

  it('lets a cashier cancel with a manager PIN', async () => {
    const bill = await payNew();
    const response = await cancel(bill, cancelBody(approved()), headers);

    expect(response.status).toBe(200);

    const row = await testDb.db.auditLog.findFirstOrThrow({
      where: { action: 'bill.cancel' },
    });

    expect(row.after).toContain(manager.staffId);
    expect(row.after).not.toContain('1234' + '"');
  });

  it('refuses without a manager, with a wrong PIN and with an approver who may not', async () => {
    const bill = await payNew();
    const other = await signIn(['bill.edit']);

    expect(await readCode(await cancel(bill, cancelBody(), headers))).toBe(
      'cancel.needs_approval',
    );

    const wrong = await cancel(
      bill,
      cancelBody({ ...approved(), approverPin: '9999' }),
      headers,
    );

    expect(wrong.status).toBe(401);
    expect(
      (
        await testDb.db.staff.findUniqueOrThrow({
          where: { id: manager.staffId },
        })
      ).failedPinCount,
    ).toBe(1);

    const notAllowed = await cancel(
      bill,
      cancelBody({ approverStaffId: other.staffId, approverPin: '1234' }),
      headers,
    );

    expect(notAllowed.status).toBe(403);
    expect(await countEvents('bill.cancelled')).toBe(0);
  });

  it('answers 409 for a second cancel, and the same request again changes nothing', async () => {
    const bill = await payNew();
    const body = cancelBody({ ...approved(), copy: true, newOrderId: newId() });
    const first = await readResult(await cancel(bill, body, headers));
    const again = await readResult(
      await cancel(bill, { ...body, approverPin: '9999' }, headers),
    );

    expect(again.copy?.id).toBe(first.copy?.id);
    expect(await readCode(await cancel(bill))).toBe('bill.already_cancelled');
    expect((await readShift()).expectedCashPaise).toBe(50_000);
    expect(await testDb.db.order.count()).toBe(2);
    expect(await countEvents('bill.cancelled')).toBe(1);
  });

  it("takes the reason from the owner's list, with a note for Other", async () => {
    const bill = await payNew();

    expect(
      await readCode(await cancel(bill, cancelBody({ reason: 'Bored' }))),
    ).toBe('cancel.reason_unknown');
    expect((await cancel(bill, cancelBody({ reason: 'Other' }))).status).toBe(
      400,
    );

    const { bill: cancelled } = await readResult(
      await cancel(bill, cancelBody({ reason: 'Other', note: 'Spilt' })),
    );

    expect(cancelled.cancelReason).toBe('Other: Spilt');
  });

  it('puts points and the visit back as saved, whatever the rule says now', async () => {
    const customer = await testDb.db.customer.create({
      data: { phone: '9876543210', phoneLast4: '3210' },
    });
    const bill = await payNew();

    await testDb.db.order.update({
      where: { id: bill.orderId },
      data: { customerId: customer.id },
    });
    await testDb.db.customer.update({
      where: { id: customer.id },
      data: { pointsBalance: 3, visitCount: 1 },
    });
    await testDb.db.customerPoints.createMany({
      data: [
        {
          customerId: customer.id,
          billId: bill.id,
          points: -5,
          reason: 'used',
        },
        {
          customerId: customer.id,
          billId: bill.id,
          points: 12,
          reason: 'earned',
        },
      ],
    });
    await cancel(bill);

    expect(
      await testDb.db.customer.findUniqueOrThrow({
        where: { id: customer.id },
      }),
    ).toMatchObject({ pointsBalance: -4, visitCount: 0 });
    expect(
      await testDb.db.customerPoints.findFirstOrThrow({
        where: { reason: 'bill_cancelled' },
      }),
    ).toMatchObject({ points: -7, billId: bill.id });
  });

  it('copies the dishes to a new bill, sent already and without discounts', async () => {
    const order = await openOrder(2);

    await call('POST', `/orders/${order.id}/discounts`, {
      id: newId(),
      type: 'percent',
      value: 500,
      reason: 'Regular',
      ...approved(),
    });
    const current = (await (
      await call('GET', `/orders/${order.id}`)
    ).json()) as IOrder;
    const bill = await readBill(await pay(current));
    const newOrderId = newId();
    const { copy } = await readResult(
      await cancel(bill, cancelBody({ copy: true, newOrderId })),
    );

    expect(copy).toMatchObject({
      id: newOrderId,
      status: 'open',
      orderType: 'token',
      discounts: [],
      unsentCount: 0,
      lines: [{ itemName: 'Thali', quantity: 2, unitPricePaise: 9_990 }],
    });
    expect(copy?.tokenNo).not.toBe(bill.tokenNo);
  });

  it('puts the copy back on its free table, and makes it a parcel when the table is taken', async () => {
    const { order, tableId } = await seat();

    await sendAll(order.id);
    const bill = await readBill(await pay(order));
    const first = await readResult(
      await cancel(bill, cancelBody({ copy: true, newOrderId: newId() })),
    );

    expect(first.copy?.table?.id).toBe(tableId);
    expect(
      await testDb.db.diningTable.findUniqueOrThrow({ where: { id: tableId } }),
    ).toMatchObject({ currentOrderId: first.copy?.id, status: 'eating' });

    const second = await readBill(await pay(first.copy!));

    await openOrder(1, { orderType: 'table', tableId });
    const moved = await readResult(
      await cancel(second, cancelBody({ copy: true, newOrderId: newId() })),
    );

    expect(moved.copy).toMatchObject({ orderType: 'parcel', table: null });
  });

  it('cancels nothing when the copy cannot be made', async () => {
    const bill = await payNew();

    await testDb.db.shift.updateMany({ data: { closedAt: new Date() } });
    const response = await cancel(
      bill,
      cancelBody({ copy: true, newOrderId: newId() }),
    );

    expect(await readCode(response)).toBe('shift.not_open');
    expect(
      (await testDb.db.bill.findUniqueOrThrow({ where: { id: bill.id } }))
        .status,
    ).toBe('paid');
  });

  it("hides another branch's bill", async () => {
    const bill = await payNew();
    const elsewhere = await signIn(
      ['bill.edit', 'bill.cancel'],
      await createBranch(testDb.db),
    );

    expect((await cancel(bill, cancelBody(), elsewhere)).status).toBe(404);
  });
});

describe('cancelling a running order', () => {
  const cancelOrder = (order: IOrder, changes: object = {}, as = headers) =>
    call(
      'POST',
      `/orders/${order.id}/cancel`,
      {
        requestId: newId(),
        reason: 'Customer changed their mind',
        ...approved(),
        ...changes,
      },
      as,
    );

  beforeEach(async () => {
    manager = await signIn(['bill.edit', 'bill.cancel']);
  });

  it('frees the table and takes no bill number or cash', async () => {
    const { order, tableId } = await seat();
    const requestId = newId();
    const response = await cancelOrder(order, { requestId });

    expect(((await response.json()) as IOrder).status).toBe('cancelled');
    expect((await cancelOrder(order, { requestId })).status).toBe(200);
    expect(await readCode(await cancelOrder(order))).toBe('order.closed');
    expect(
      await testDb.db.diningTable.findUniqueOrThrow({ where: { id: tableId } }),
    ).toMatchObject({ currentOrderId: null, status: 'free' });
    expect(await testDb.db.bill.count()).toBe(0);
    expect(await countEvents('bill.cancelled')).toBe(1);
    expect(
      await testDb.db.auditLog.findMany({ where: { action: 'order.cancel' } }),
    ).toHaveLength(1);
  });

  it('needs a manager, and leaves a paid order alone', async () => {
    const order = await openOrder();

    expect(
      await readCode(
        await cancelOrder(order, {
          approverStaffId: undefined,
          approverPin: undefined,
        }),
      ),
    ).toBe('cancel.needs_approval');

    await pay(order);

    expect(await readCode(await cancelOrder(order))).toBe('order.closed');
  });
});
