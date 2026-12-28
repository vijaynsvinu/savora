import {
  DEVICE_TOKEN_HEADER,
  newId,
  type ICustomerCard,
  type IFloorPlanView,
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
/** May open and change bills and seat guests, but not see customers. */
let captain: Record<string, string>;
let tableId: string;
let variants: Record<string, string>;

const PHONE = '9876543210';
const DELIVERY = {
  orderType: 'delivery',
  customerPhone: PHONE,
  customerName: 'Meena',
  deliveryAddress: '12 Temple Street',
};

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

const setCustomer = (
  orderId: string,
  phone = PHONE,
  name?: string,
  headers = cashier,
) => call('PUT', `/orders/${orderId}/customer`, { phone, name }, headers);

const removeCustomer = (orderId: string, headers = cashier) =>
  call('DELETE', `/orders/${orderId}/customer`, undefined, headers);

async function lookup(phone = PHONE): Promise<ICustomerCard | null> {
  const response = await call('GET', `/customers/lookup?phone=${phone}`);

  expect(response.status).toBe(200);

  return (await response.json()) as ICustomerCard | null;
}

async function errorCode(response: Response): Promise<string> {
  return (await readErrorBody(response)).error.code;
}

const addDish = (orderId: string, dish: string, headers = cashier) =>
  call(
    'POST',
    `/orders/${orderId}/lines`,
    { lineId: newId(), variantId: variants[dish], quantity: 1 },
    headers,
  );

/** A paid bill of the customer with these dishes. Payment is not built yet. */
async function paidBill(dishes: string[]): Promise<string> {
  const order = await openBill();

  await setCustomer(order.id);

  for (const dish of dishes) await addDish(order.id, dish);

  await testDb.db.order.update({
    where: { id: order.id },
    data: { status: 'billed' },
  });

  return order.id;
}

async function changes() {
  return Promise.all([
    testDb.db.auditLog.count({
      where: { action: { startsWith: 'order.customer.' } },
    }),
    testDb.db.event.count({ where: { type: 'bill.updated' } }),
  ]);
}

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  cashier = await signIn([
    'bill.create',
    'bill.edit',
    'table.manage',
    'payment.take',
    'customer.manage',
  ]);
  captain = await signIn(['bill.create', 'bill.edit', 'table.manage']);

  const area = await testDb.db.diningArea.create({
    data: { branchId, name: 'Main hall', sortOrder: 0 },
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

  tableId = table.id;

  const category = await testDb.db.category.create({
    data: { name: 'Tiffin' },
  });
  const taxRate = await testDb.db.taxRate.create({
    data: { name: 'GST 5%', rateBp: 500 },
  });
  const station = await testDb.db.station.create({
    data: { branchId, name: 'Kitchen' },
  });

  variants = {};

  for (const [index, name] of ['Dosa', 'Idli', 'Coffee'].entries()) {
    const dish = await testDb.db.menuItem.create({
      data: {
        code: `D${index}`,
        name,
        foodType: 'veg',
        categoryId: category.id,
        taxRateId: taxRate.id,
        stationId: station.id,
        variants: {
          create: [{ name: 'Regular', pricePaise: 5000, isDefault: true }],
        },
      },
      include: { variants: true },
    });

    variants[name] = dish.variants[0]!.id;
  }

  await call('POST', '/shifts', { openingCashPaise: 0 });
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('looking a customer up by phone', () => {
  it('answers nothing for a new phone, and refuses a wrong one', async () => {
    expect(await lookup()).toBeNull();

    for (const phone of ['12345', '5876543210', '98765432101', '']) {
      const response = await call('GET', `/customers/lookup?phone=${phone}`);

      expect(response.status).toBe(400);
    }
  });

  it('gives the card with visits, points and the usual dish', async () => {
    await paidBill(['Dosa', 'Coffee']);
    await paidBill(['Dosa']);
    await paidBill(['Idli', 'Idli', 'Idli']);
    // Visits and points are kept by payment, which is not built yet
    await testDb.db.customer.update({
      where: { phone: PHONE },
      data: { visitCount: 3, pointsBalance: 12 },
    });

    expect(await lookup()).toMatchObject({
      phone: PHONE,
      name: null,
      visitCount: 3,
      pointsBalance: 12,
      usualDish: 'Dosa',
    });
  });

  it('breaks a tie by the latest bill, leaving out cancelled lines', async () => {
    await paidBill(['Coffee']);
    const last = await paidBill(['Idli', 'Dosa']);

    await testDb.db.orderLine.updateMany({
      where: { orderId: last, itemName: 'Idli' },
      data: { status: 'cancelled' },
    });

    expect((await lookup())!.usualDish).toBe('Dosa');
  });

  it('has no usual dish before a bill is paid', async () => {
    const order = await openBill();

    await setCustomer(order.id);
    await addDish(order.id, 'Dosa');

    expect((await lookup())!.usualDish).toBeNull();
  });

  it('needs customer.manage', async () => {
    const response = await call(
      'GET',
      `/customers/lookup?phone=${PHONE}`,
      undefined,
      captain,
    );

    expect(response.status).toBe(403);
  });
});

describe('adding a customer to a bill', () => {
  it('shows them on the bill and makes one customer for the phone', async () => {
    const first = await openBill();
    const second = await openBill();
    const answers = await Promise.all([
      setCustomer(first.id, PHONE, 'Arjun K'),
      setCustomer(second.id),
    ]);

    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    expect(await testDb.db.customer.count()).toBe(1);

    const saved = await testDb.db.customer.findFirstOrThrow();

    expect(saved).toMatchObject({ name: 'Arjun K', phoneLast4: '3210' });
    expect(await answers[0]!.json()).toMatchObject({
      customer: { id: saved.id, name: 'Arjun K', phone: PHONE },
    });
  });

  it('fills a missing name and never replaces a saved one', async () => {
    const first = await openBill();
    const second = await openBill();

    await setCustomer(first.id);
    await setCustomer(first.id, PHONE, 'Arjun K');
    await setCustomer(second.id, PHONE, 'Arjun Kumar');

    expect((await lookup())!.name).toBe('Arjun K');
    // Each bill keeps what was typed for it
    const bill = await testDb.db.order.findUniqueOrThrow({
      where: { id: second.id },
    });

    expect(bill.customerName).toBe('Arjun Kumar');
  });

  it('changes nothing when the same customer is sent again', async () => {
    const order = await openBill();

    await setCustomer(order.id, PHONE, 'Arjun K');
    await setCustomer(order.id, PHONE, 'Arjun K');
    await setCustomer(order.id);

    expect(await changes()).toEqual([1, 1]);
  });

  it('takes the customer off again, once', async () => {
    const order = await openBill();

    await setCustomer(order.id);

    const response = await removeCustomer(order.id);

    expect(await response.json()).toMatchObject({ customer: null });
    expect((await removeCustomer(order.id)).status).toBe(200);
    expect(await changes()).toEqual([2, 2]);
    // The customer stays for next time
    expect(await testDb.db.customer.count()).toBe(1);
  });

  it('keeps the phone and name out of events and audit rows', async () => {
    const order = await openBill();

    await openBill(DELIVERY);

    await setCustomer(order.id, PHONE, 'Arjun K');
    await removeCustomer(order.id);

    const events = await testDb.db.event.findMany();
    const audits = await testDb.db.auditLog.findMany();

    expect(JSON.stringify([events, audits])).not.toMatch(
      /9876543210|Arjun|Meena|Temple/,
    );
  });

  it('works on a held bill and not on a closed one', async () => {
    const order = await openBill();

    await call('POST', `/orders/${order.id}/hold`);
    expect((await setCustomer(order.id)).status).toBe(200);

    await testDb.db.order.update({
      where: { id: order.id },
      data: { status: 'billed' },
    });

    expect(await errorCode(await setCustomer(order.id))).toBe('order.closed');
    expect(await errorCode(await removeCustomer(order.id))).toBe(
      'order.closed',
    );
  });

  it('does not reach another branch, which shares the customer', async () => {
    const order = await openBill();
    const other = await createBranch(testDb.db);
    const stranger = await signIn(['bill.create', 'customer.manage'], other);

    await setCustomer(order.id);

    expect((await setCustomer(order.id, PHONE, 'X', stranger)).status).toBe(
      404,
    );
    expect((await removeCustomer(order.id, stranger)).status).toBe(404);

    const response = await call(
      'GET',
      `/customers/lookup?phone=${PHONE}`,
      undefined,
      stranger,
    );

    expect(await response.json()).toMatchObject({ phone: PHONE });
  });

  it('needs customer.manage, which is enough to see the answer', async () => {
    const order = await openBill();
    const onlyCustomers = await signIn(['customer.manage']);

    expect((await setCustomer(order.id, PHONE, 'A', captain)).status).toBe(403);
    expect((await removeCustomer(order.id, captain)).status).toBe(403);

    const response = await setCustomer(order.id, PHONE, 'A', onlyCustomers);

    expect(await response.json()).toMatchObject({
      customer: { phone: PHONE },
    });
  });
});

describe('a delivery customer', () => {
  it('comes from the phone typed with the bill, with no extra permission', async () => {
    const first = await openBill(DELIVERY, captain);
    await openBill(DELIVERY, captain);

    expect(await testDb.db.customer.count()).toBe(1);
    expect(first.customer).toMatchObject({ name: 'Meena', phone: PHONE });
    expect((await lookup())!.name).toBe('Meena');
    expect(first.customer!.id).toBe((await lookup())!.id);
  });

  it('can have the phone corrected but not removed', async () => {
    const order = await openBill(DELIVERY);

    expect(await errorCode(await removeCustomer(order.id))).toBe(
      'order.delivery_needs_phone',
    );

    const response = await setCustomer(order.id, '9812345678');

    // The name given for the delivery stays
    expect(await response.json()).toMatchObject({
      customer: { name: 'Meena', phone: '9812345678' },
      deliveryAddress: '12 Temple Street',
    });
  });
});

describe('the name on a bill', () => {
  it('stays when the same phone is sent again without one', async () => {
    await openBill(DELIVERY);
    const order = await openBill();

    await setCustomer(order.id, PHONE, 'Arjun K');

    const response = await setCustomer(order.id);

    expect(await response.json()).toMatchObject({
      customer: { name: 'Arjun K' },
    });
  });

  it('goes to a new customer when a delivery phone is corrected', async () => {
    const order = await openBill(DELIVERY);

    await setCustomer(order.id, '9812345678');

    expect((await lookup('9812345678'))!.name).toBe('Meena');
  });

  it('does not rename a customer the corrected phone belongs to', async () => {
    const other = await openBill();

    await setCustomer(other.id, '9812345678');

    const order = await openBill(DELIVERY);
    const response = await setCustomer(order.id, '9812345678');

    expect(await response.json()).toMatchObject({
      customer: { name: 'Meena' },
    });
    expect((await lookup('9812345678'))!.name).toBeNull();
  });
});

describe('who sees the customer', () => {
  it('hides a table guest from a captain on every answer and the plan', async () => {
    const orderId = newId();
    const seat = (headers: Record<string, string>) =>
      call('POST', `/tables/${tableId}/seat`, { orderId, guests: 2 }, headers);

    await seat(captain);
    await setCustomer(orderId, PHONE, 'Arjun K');

    const answers = [
      await call('GET', `/orders/${orderId}`, undefined, captain),
      await seat(captain),
      await call(
        'POST',
        '/orders',
        { id: orderId, orderType: 'table', tableId },
        captain,
      ),
      await addDish(orderId, 'Dosa', captain),
      await call('POST', `/orders/${orderId}/hold`, undefined, captain),
      await call('GET', '/orders', undefined, captain),
      await call('GET', '/tables', undefined, captain),
    ];

    for (const answer of answers) {
      expect(answer.ok).toBe(true);
      expect(await answer.text()).not.toMatch(/9876543210|Arjun/);
    }

    const seen = await call('GET', `/orders/${orderId}`);
    const plan = await call('GET', '/tables');

    expect(await seen.json()).toMatchObject({ customer: { phone: PHONE } });
    expect(
      ((await plan.json()) as IFloorPlanView).areas[0]!.tables[0]!.order,
    ).toMatchObject({ guestName: 'Arjun K' });
  });

  it('shows a delivery to whoever may open bills', async () => {
    const order = await openBill(DELIVERY);
    const response = await call(
      'GET',
      `/orders/${order.id}`,
      undefined,
      captain,
    );

    expect(await response.json()).toMatchObject({
      customer: { phone: PHONE },
      deliveryAddress: '12 Temple Street',
    });
  });
});
