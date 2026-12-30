import {
  DEFAULT_CUSTOMER_POINTS,
  DEVICE_TOKEN_HEADER,
  newId,
  type IBill,
  type ICustomerPointsRow,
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

const CASHIER: TPermission[] = [
  'bill.create',
  'bill.edit',
  'bill.discount',
  'payment.take',
  'customer.manage',
];
const PHONE = '9800000001';

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let headers: Record<string, string>;
let roleId: string;
let variantId: string;

async function signIn(permissions: TPermission[]) {
  const device = await createDevice(testDb.db, branchId);
  const staff = await createStaff(testDb.db, { branchId, permissions });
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
    roleId: staff.roleId,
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

const readOrder = async (response: Response) =>
  (await response.json()) as IOrder;
const readCode = async (response: Response) =>
  (await readErrorBody(response)).error.code;

const setRule = (changes: object = {}) => {
  const value = JSON.stringify({
    ...DEFAULT_CUSTOMER_POINTS,
    enabled: true,
    ...changes,
  });

  return testDb.db.setting.upsert({
    where: { branchId_key: { branchId, key: 'customer.points' } },
    create: { branchId, key: 'customer.points', value },
    update: { value },
  });
};

const readCustomer = () =>
  testDb.db.customer.findUniqueOrThrow({ where: { phone: PHONE } });

/** A balance with the row behind it, as payment keeps them. */
async function givePoints(points: number) {
  await testDb.db.customer.upsert({
    where: { phone: PHONE },
    create: {
      phone: PHONE,
      phoneLast4: PHONE.slice(-4),
      pointsBalance: points,
      points: { create: { points, reason: 'adjusted' } },
    },
    update: { pointsBalance: points },
  });
}

/** A token bill of one dish size, ₹100 a plate, for the customer. */
async function openOrder(quantity = 1, phone: string | null = PHONE) {
  const id = newId();

  await call('POST', '/orders', { id, orderType: 'token' });
  const added = await call('POST', `/orders/${id}/lines`, {
    lineId: newId(),
    variantId,
    quantity,
  });

  if (!phone) return readOrder(added);

  return readOrder(await call('PUT', `/orders/${id}/customer`, { phone }));
}

const usePoints = (orderId: string, as = headers) =>
  call('PUT', `/orders/${orderId}/points`, undefined, as);

const payment = (order: IOrder) => {
  const amountPaise = order.totals.totalPaise;

  return {
    paymentId: newId(),
    payments: amountPaise ? [{ method: 'cash', amountPaise }] : [],
    expectedTotalPaise: amountPaise,
    print: false,
    sendWhatsApp: false,
  };
};

const pay = (order: IOrder, body: object = payment(order)) =>
  call('POST', `/orders/${order.id}/pay`, body);
const readBill = async (response: Response) => (await response.json()) as IBill;

async function expectBalanceMatchesRows() {
  const { _sum } = await testDb.db.customerPoints.aggregate({
    _sum: { points: true },
  });

  expect((await readCustomer()).pointsBalance).toBe(_sum.points ?? 0);
}

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  await testDb.db.branch.update({
    where: { id: branchId },
    data: { fssaiNo: '11223344556677' },
  });
  ({ headers, roleId } = await signIn(CASHIER));

  const dish = await testDb.db.menuItem.create({
    data: {
      code: 'D1',
      name: 'Thali',
      foodType: 'veg',
      category: { create: { name: 'Meals' } },
      taxRate: { create: { name: 'GST 5%', rateBp: 500 } },
      station: { create: { branchId, name: 'Kitchen' } },
      variants: {
        create: [{ name: 'Regular', pricePaise: 10_000, isDefault: true }],
      },
    },
    include: { variants: true },
  });

  variantId = dish.variants[0]!.id;
  await call('POST', '/shifts', { openingCashPaise: 0 });
  await setRule();
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('paying with a customer on the bill', () => {
  it('adds one visit and earns points, once for a resend', async () => {
    const order = await openOrder(3);
    const body = payment(order);
    const bill = await readBill(await pay(order, body));

    await pay(order, body);

    // ₹315 earns 3 points
    expect(bill.pointsEarned).toBe(3);
    expect(await readCustomer()).toMatchObject({
      visitCount: 1,
      pointsBalance: 3,
    });
    expect((await readCustomer()).lastVisitAt).not.toBeNull();
    await expectBalanceMatchesRows();
  });

  it('counts the visit but writes no points rows with the rule off', async () => {
    await setRule({ enabled: false });
    await pay(await openOrder(3));

    expect((await readCustomer()).visitCount).toBe(1);
    expect(await testDb.db.customerPoints.count()).toBe(0);
  });

  it('changes nothing when the payment fails', async () => {
    const order = await openOrder(3);

    await pay(order, { ...payment(order), expectedTotalPaise: 1 });

    expect((await readCustomer()).visitCount).toBe(0);
    expect(await testDb.db.customerPoints.count()).toBe(0);
  });
});

describe('using points', () => {
  it('takes all of them off before tax, and the bill keeps reading the same', async () => {
    await givePoints(120);

    const order = await readOrder(await usePoints((await openOrder(3)).id));

    // ₹300 less ₹120, then 5% GST
    expect(order.totals).toMatchObject({
      pointsUsed: 120,
      pointsPaise: 12_000,
      discountPaise: 0,
      totalPaise: 18_900,
    });

    const bill = await readBill(await pay(order));

    expect((await readCustomer()).pointsBalance).toBe(1);
    await expectBalanceMatchesRows();
    await givePoints(900);
    expect(
      (await readBill(await call('GET', `/bills/${bill.id}`))).totals,
    ).toEqual(bill.totals);
  });

  it('uses only what the bill needs, and pays a ₹0 bill', async () => {
    await givePoints(500);

    const order = await readOrder(await usePoints((await openOrder()).id));

    expect(order.totals).toMatchObject({ pointsUsed: 100, totalPaise: 0 });
    expect((await pay(order)).status).toBe(201);
    expect((await readCustomer()).pointsBalance).toBe(400);
  });

  it('does not count towards the discount limit', async () => {
    await testDb.db.setting.create({
      data: {
        branchId,
        key: 'discount.limits',
        value: JSON.stringify({
          [roleId]: { maxPercentBp: 1000, maxFlatPaise: 10_000 },
        }),
      },
    });
    await givePoints(200);

    const { id } = await openOrder(3);

    await usePoints(id);

    const response = await call('POST', `/orders/${id}/discounts`, {
      id: newId(),
      type: 'percent',
      value: 1000,
      reason: 'Regular customer',
    });

    expect(response.status).toBe(201);
    // ₹300 less 10%, less 200 points
    expect((await readOrder(response)).totals.totalPaise).toBe(7_400);
  });

  it('spends a balance once across two bills', async () => {
    await givePoints(100);

    const first = await readOrder(await usePoints((await openOrder(2)).id));
    const second = await readOrder(await usePoints((await openOrder(2)).id));

    expect((await pay(first)).status).toBe(201);

    // The other bill loses its points at once, so its old total is refused
    const other = await readOrder(await call('GET', `/orders/${second.id}`));

    expect(other.totals.pointsUsed).toBe(0);
    expect(await readCode(await pay(second))).toBe('payment.amount_mismatch');
    expect(await testDb.db.bill.count()).toBe(1);
    await expectBalanceMatchesRows();
  });

  it('refuses points gone since the tap', async () => {
    await givePoints(100);

    const order = await readOrder(await usePoints((await openOrder(2)).id));

    await testDb.db.customer.updateMany({ data: { pointsBalance: 10 } });

    expect(await readCode(await pay(order))).toBe('points.too_few');
    expect(await testDb.db.bill.count()).toBe(0);
  });

  it('says so when the bill is too small', async () => {
    await givePoints(500);
    await setRule({ minPointsToUse: 200 });

    const { id } = await openOrder();

    expect(await readCode(await usePoints(id))).toBe('points.bill_too_small');
  });

  it('lets only the owner change the points rule', async () => {
    const manager = await signIn(['settings.manage']);
    const response = await call(
      'PUT',
      '/settings/customer.points',
      { value: DEFAULT_CUSTOMER_POINTS, version: 0 },
      manager.headers,
    );

    expect(response.status).toBe(403);
  });

  it.each([
    ['another customer', 'PUT', { phone: '9800000002' }],
    ['the customer taken off', 'DELETE', undefined],
  ])('drops them with %s', async (_name, method, body) => {
    await givePoints(120);

    const { id } = await openOrder(3);

    await usePoints(id);

    const changed = await readOrder(
      await call(method, `/orders/${id}/customer`, body),
    );

    expect(changed.totals.pointsUsed).toBe(0);
  });

  it('can be taken off again', async () => {
    await givePoints(120);

    const { id } = await openOrder(3);

    await usePoints(id);

    const off = await call('DELETE', `/orders/${id}/points`);

    expect((await readOrder(off)).totals.pointsUsed).toBe(0);
  });

  it('refuses too few points, the rule off, no customer or no permission', async () => {
    await givePoints(49);

    const order = await openOrder(3);

    expect(await readCode(await usePoints(order.id))).toBe('points.too_few');

    await setRule({ enabled: false });
    expect(await readCode(await usePoints(order.id))).toBe('points.off');

    const nobody = await openOrder(1, null);

    expect(await readCode(await usePoints(nobody.id))).toBe(
      'order.no_customer',
    );

    const captain = await signIn(['bill.create']);

    expect((await usePoints(order.id, captain.headers)).status).toBe(403);
  });
});

describe('a customer points list', () => {
  it('lists the newest first, with the bill number', async () => {
    await givePoints(120);

    const bill = await readBill(
      await pay(await readOrder(await usePoints((await openOrder(3)).id))),
    );
    const { id } = await readCustomer();
    const response = await call('GET', `/customers/${id}/points`);
    const rows = (await response.json()) as ICustomerPointsRow[];

    expect(rows.map((row) => [row.points, row.reason, row.billNo])).toEqual([
      [1, 'earned', bill.billNo],
      [-120, 'used', bill.billNo],
      [120, 'adjusted', null],
    ]);
  });
});
