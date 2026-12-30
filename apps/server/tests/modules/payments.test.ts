import {
  DEFAULT_SERVICE_STYLE,
  DEVICE_TOKEN_HEADER,
  newId,
  type IBill,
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

  return { ...base, Authorization: `Bearer ${session.token}` };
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

async function expectNothingSaved() {
  expect(await testDb.db.bill.count()).toBe(0);
  expect(await testDb.db.payment.count()).toBe(0);
  expect((await readShift()).expectedCashPaise).toBe(50_000);
  expect(
    await testDb.db.event.count({ where: { type: 'payment.taken' } }),
  ).toBe(0);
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

describe('taking a payment', () => {
  it.each(['cash', 'upi', 'card'])(
    'issues one bill with one %s payment, and only cash goes to the drawer',
    async (method) => {
      const order = await openOrder();
      const amountPaise = order.totals.totalPaise;
      const response = await pay(
        order,
        payment(order, { payments: [{ method, amountPaise }] }),
      );
      const bill = await readBill(response);

      expect(response.status).toBe(201);
      expect(bill.payments).toMatchObject([
        { method, amountPaise, changePaise: 0 },
      ]);
      expect((await readShift()).expectedCashPaise).toBe(
        50_000 + (method === 'cash' ? amountPaise : 0),
      );
    },
  );

  it('BE-12: splits cash and UPI, with change on the cash part', async () => {
    const order = await openOrder(3);
    const upiPaise = order.totals.totalPaise - 20_000;
    const bill = await readBill(
      await pay(
        order,
        payment(order, {
          payments: [
            { method: 'cash', amountPaise: 20_000, tenderedPaise: 50_000 },
            { method: 'upi', amountPaise: upiPaise, reference: 'UPI-77' },
          ],
        }),
      ),
    );

    expect(bill.payments).toMatchObject([
      { method: 'cash', changePaise: 30_000, reference: null },
      { method: 'upi', changePaise: 0, reference: 'UPI-77' },
    ]);
    expect((await readShift()).expectedCashPaise).toBe(70_000);
    expect(await testDb.db.bill.count()).toBe(1);
  });

  it('BE-14: issues a ₹0 bill with no payments, once', async () => {
    const order = await openOrder();

    await testDb.db.billDiscount.create({
      data: {
        orderId: order.id,
        type: 'percent',
        value: 10_000,
        reason: 'Staff meal',
        givenById: order.createdBy.id,
      },
    });

    const body = payment(order, { payments: [], expectedTotalPaise: 0 });
    const first = await pay(order, body);
    const again = await pay(order, body);

    expect([first.status, again.status]).toEqual([201, 200]);
    expect(await readBill(again)).toMatchObject({ payments: [] });
    expect(await testDb.db.bill.count()).toBe(1);
  });

  it('PM-01: a resend of the payment id answers the same bill', async () => {
    const order = await openOrder();
    const body = payment(order);
    const first = await readBill(await pay(order, body));
    // Print unticked before the retry: still the same payment
    const again = await pay(order, { ...body, print: false });

    expect(again.status).toBe(200);
    expect(await readBill(again)).toEqual(first);
    expect(await testDb.db.payment.count()).toBe(1);
    expect((await readShift()).expectedCashPaise).toBe(
      50_000 + order.totals.totalPaise,
    );
  });

  it('CL-04: makes one bill of two payments at once, and names the counter', async () => {
    const order = await openOrder();
    const answers = await Promise.all([pay(order), pay(order)]);
    const refused = answers.find((each) => each.status === 409)!;

    expect(answers.map((each) => each.status).sort()).toEqual([201, 409]);
    expect((await readErrorBody(refused)).error).toMatchObject({
      code: 'order.closed',
      details: { paidOnDeviceName: 'Counter 2' },
    });
    expect(await testDb.db.payment.count()).toBe(1);
  });

  it.each([
    ['PM-03: payments that do not add up', { short: 100, expected: 0 }],
    ['CL-05: a total the cashier did not see', { short: 0, expected: 100 }],
  ])(
    'refuses %s, saves nothing and keeps the number',
    async (_name, change) => {
      const order = await openOrder();
      const { totalPaise } = order.totals;
      const response = await pay(
        order,
        payment(order, {
          payments: [
            { method: 'cash', amountPaise: totalPaise - change.short },
          ],
          expectedTotalPaise: totalPaise - change.expected,
        }),
      );

      expect(response.status).toBe(409);
      expect((await readErrorBody(response)).error).toMatchObject({
        code: 'payment.amount_mismatch',
        details: { totalPaise },
      });
      await expectNothingSaved();
      expect((await readBill(await pay(order))).billNo).toMatch(/\/00001$/);
    },
  );

  it('PM-02: rolls everything back when a step fails halfway', async () => {
    const { order, tableId } = await seat();

    await testDb.db.orderLine.updateMany({ data: { sentQuantity: 1 } });
    // Fails the last write of the transaction, after the number is taken
    await testDb.db.$executeRawUnsafe(
      `CREATE TRIGGER fail_payment BEFORE INSERT ON "Event"
       WHEN NEW.type = 'payment.taken' BEGIN SELECT RAISE(ABORT, 'no'); END`,
    );

    expect((await pay(order)).status).toBe(500);
    await expectNothingSaved();
    expect(
      (
        await testDb.db.diningTable.findUniqueOrThrow({
          where: { id: tableId },
        })
      ).currentOrderId,
    ).toBe(order.id);

    await testDb.db.$executeRawUnsafe('DROP TRIGGER fail_payment');

    expect((await readBill(await pay(order))).billNo).toMatch(/\/00001$/);
  });

  it('frees the table and tells the screens', async () => {
    const { order, tableId } = await seat();

    await testDb.db.orderLine.updateMany({ data: { sentQuantity: 1 } });
    await pay(order);

    const table = await testDb.db.diningTable.findUniqueOrThrow({
      where: { id: tableId },
    });
    const events = await testDb.db.event.findMany({
      where: { type: { in: ['payment.taken', 'table.status'] } },
      orderBy: { seq: 'asc' },
    });

    expect(table).toMatchObject({ status: 'free', currentOrderId: null });
    expect(events.slice(-2).map((each) => each.type)).toEqual([
      'table.status',
      'payment.taken',
    ]);
    expect(JSON.parse(events.at(-1)!.payload)).toMatchObject({
      tableId,
      methods: ['cash'],
      paidOnDeviceName: 'Counter 2',
    });
  });

  it('refuses a table bill with dishes not sent', async () => {
    const { order } = await seat();

    expect(await readCode(await pay(order))).toBe('order.unsent_items');
    await expectNothingSaved();
  });

  it.each([
    { orderType: 'token', payFirst: false },
    { orderType: 'parcel', payFirst: false },
    {
      orderType: 'delivery',
      payFirst: true,
      customerPhone: '9800000002',
      customerName: 'Meera',
      deliveryAddress: '1 MG Road',
    },
  ])(
    'refuses unsent dishes on a $orderType bill (pay first: $payFirst)',
    async ({ payFirst, ...body }) => {
      await testDb.db.setting.create({
        data: {
          branchId,
          key: 'service.style',
          value: JSON.stringify({
            style: 'both',
            tokens: { ...DEFAULT_SERVICE_STYLE.tokens, payFirst },
          }),
        },
      });

      const order = await openOrder(1, body);

      expect(await readCode(await pay(order))).toBe('order.unsent_items');
      await expectNothingSaved();
    },
  );

  it('hides a payment reference from someone who takes no payments, and refuses a card number', async () => {
    const order = await openOrder();
    const amountPaise = order.totals.totalPaise;
    const card = (reference: string) =>
      payment(order, {
        payments: [{ method: 'card', amountPaise, reference }],
      });

    expect((await pay(order, card('4111 1111 1111 1111'))).status).toBe(400);

    const bill = await readBill(await pay(order, card('slip 4421')));
    const captain = await signIn(['bill.create']);
    const seen = await call('GET', `/bills/${bill.id}`, undefined, captain);

    expect(bill.payments[0]!.reference).toBe('slip 4421');
    expect((await readBill(seen)).payments[0]!.reference).toBeNull();
  });

  it('refuses a held bill, and any bill with no open shift', async () => {
    const order = await openOrder();

    await call('POST', `/orders/${order.id}/hold`);

    expect(await readCode(await pay(order))).toBe('order.held');

    await testDb.db.shift.updateMany({ data: { closedAt: new Date() } });

    expect(await readCode(await pay(order))).toBe('shift.not_open');
    await expectNothingSaved();
  });

  it('says a paid bill is closed even after the shift is', async () => {
    const order = await openOrder();

    await pay(order);
    await testDb.db.shift.updateMany({ data: { closedAt: new Date() } });

    expect(await readCode(await pay(order))).toBe('order.closed');
  });

  it('needs payment.take, in the order branch', async () => {
    const order = await openOrder();
    const waiter = await signIn(['bill.create']);
    const stranger = await signIn(PAY, await createBranch(testDb.db));

    expect((await pay(order, payment(order), waiter)).status).toBe(403);
    expect((await pay(order, payment(order), stranger)).status).toBe(404);
  });

  it('hides the customer from someone without customer.manage', async () => {
    const order = await openOrder();

    await testDb.db.order.update({
      where: { id: order.id },
      data: { customerName: 'Meera', customerPhone: '9800000001' },
    });

    const bill = await readBill(await pay(order));
    const event = await testDb.db.event.findFirstOrThrow({
      where: { type: 'payment.taken' },
    });

    expect(bill.customer).toBeNull();
    expect(event.payload).not.toContain('9800000001');
  });

  it.each([
    ['cash given below the amount', [{ method: 'cash', tenderedPaise: 1 }]],
    ['cash given on UPI', [{ method: 'upi', tenderedPaise: 99_999 }]],
    ['a split without cash', [{ method: 'upi' }, { method: 'card' }]],
  ])('answers 400 for %s', async (_name, lines) => {
    const order = await openOrder();
    const response = await pay(
      order,
      payment(order, {
        payments: lines.map((line) => ({ amountPaise: 100, ...line })),
      }),
    );

    expect(response.status).toBe(400);
  });

  it('NU-02: gives 50 payments at once 50 numbers with no gap', async () => {
    const orders: IOrder[] = [];

    for (let index = 0; index < 50; index += 1) {
      orders.push(await openOrder());
    }

    const bills = await Promise.all(
      orders.map(async (order) => readBill(await pay(order))),
    );
    const numbers = bills.map((bill) => Number(bill.billNo.split('/').at(-1)));

    expect(numbers.sort((a, b) => a - b)).toEqual(
      Array.from({ length: 50 }, (_, index) => index + 1),
    );
  }, 30_000);
});
