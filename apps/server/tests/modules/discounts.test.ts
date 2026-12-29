import {
  calculateBillTotals,
  DEVICE_TOKEN_HEADER,
  newId,
  type IOrder,
  type ISignInResponse,
  type TDiscountLimit,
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

interface IPerson {
  staffId: string;
  headers: Record<string, string>;
}

const CASHIER_LIMIT: TDiscountLimit = {
  maxPercentBp: 1000,
  maxFlatPaise: 10_000,
};
const MANAGER_LIMIT: TDiscountLimit = {
  maxPercentBp: 5000,
  maxFlatPaise: 100_000,
};
const EDIT: TPermission[] = ['bill.create', 'bill.edit', 'payment.take'];

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let cashier: IPerson;
let manager: IPerson;
/** May change bills but not give discounts. */
let captain: IPerson;
let variantId: string;

async function signIn(
  permissions: TPermission[],
  branch = branchId,
): Promise<IPerson & { roleId: string }> {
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

  return {
    staffId: staff.id,
    roleId: staff.roleId,
    headers: { ...headers, Authorization: `Bearer ${session.token}` },
  };
}

function call(
  method: string,
  path: string,
  body?: object,
  person: IPerson = cashier,
) {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers: person.headers,
    body: body && JSON.stringify(body),
  });
}

/** A bill with this many of the ₹100 dish on each line. */
async function billWith(...quantities: number[]): Promise<IOrder> {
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

const percent = (value: number, extra: object = {}) => ({
  id: newId(),
  type: 'percent',
  value,
  reason: 'Regular customer',
  ...extra,
});

const flat = (value: number, extra: object = {}) =>
  percent(value, { type: 'flat', ...extra });

const approvedBy = (person: IPerson, pin = '1234') => ({
  approverStaffId: person.staffId,
  approverPin: pin,
});

const give = (orderId: string, body: object, person = cashier) =>
  call('POST', `/orders/${orderId}/discounts`, body, person);

const remove = (
  orderId: string,
  discountId: string,
  body: object = {},
  person = cashier,
) =>
  call(
    'POST',
    `/orders/${orderId}/discounts/${discountId}/remove`,
    body,
    person,
  );

async function given(response: Response): Promise<IOrder> {
  expect(response.status).toBe(201);

  return (await response.json()) as IOrder;
}

async function errorCode(response: Response): Promise<string> {
  return (await readErrorBody(response)).error.code;
}

const countDiscounts = () =>
  testDb.db.billDiscount.count({ where: { deletedAt: null } });

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);

  const asCashier = await signIn([...EDIT, 'bill.discount']);
  const asManager = await signIn([...EDIT, 'bill.discount']);

  cashier = asCashier;
  manager = asManager;
  captain = await signIn(EDIT);
  await testDb.db.setting.create({
    data: {
      branchId,
      key: 'discount.limits',
      value: JSON.stringify({
        [asCashier.roleId]: CASHIER_LIMIT,
        [asManager.roleId]: MANAGER_LIMIT,
      }),
    },
  });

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
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('the totals with discounts', () => {
  it('match calculateBillTotals for a dish and the bill together', async () => {
    const bill = await billWith(2, 1);
    const lineId = bill.lines[0]!.id;

    await given(await give(bill.id, percent(1000, { lineId }), manager));

    const order = await given(await give(bill.id, flat(3000), manager));
    const expected = calculateBillTotals({
      lines: [
        {
          unitPricePaise: 10_000,
          quantity: 2,
          rateBasisPoints: 500,
          discount: { type: 'percent', value: 1000 },
        },
        { unitPricePaise: 10_000, quantity: 1, rateBasisPoints: 500 },
      ],
      billDiscount: { type: 'flat', value: 3000 },
      priceMode: order.tax.priceMode,
      roundOffMode: order.tax.roundOff,
    });

    expect(order.totals).toEqual(expected);
    expect(order.discounts.map((each) => each.amountPaise)).toEqual([
      2000, 3000,
    ]);
    expect(order.discounts[0]).toMatchObject({
      lineId,
      reason: 'Regular customer',
      givenBy: { id: manager.staffId },
      approvedBy: null,
    });
  });

  it('keeps one for the bill and one for each dish', async () => {
    const bill = await billWith(3);

    await given(await give(bill.id, percent(500)));

    const order = await given(await give(bill.id, percent(1000)));

    expect(order.discounts.map((each) => each.value)).toEqual([1000]);
    expect(await countDiscounts()).toBe(1);
  });

  it('shows in the open bills list', async () => {
    const bill = await billWith(1);
    const order = await given(await give(bill.id, percent(1000)));
    const list = (await (await call('GET', '/orders')).json()) as {
      totalPaise: number;
    }[];

    expect(list[0]!.totalPaise).toBe(order.totals.totalPaise);
    expect(order.totals.totalPaise).toBeLessThan(bill.totals.totalPaise);
  });
});

describe('limits and the manager', () => {
  it('asks for a manager above the limit', async () => {
    const bill = await billWith(2);
    const response = await give(bill.id, percent(1100));
    const { error } = await readErrorBody(response);

    expect(response.status).toBe(403);
    expect(error).toMatchObject({
      code: 'discount.needs_approval',
      details: { limit: CASHIER_LIMIT },
    });
    expect(await countDiscounts()).toBe(0);
  });

  it('applies with a right PIN and records who approved it', async () => {
    const bill = await billWith(2);
    const order = await given(
      await give(bill.id, percent(2000, approvedBy(manager))),
    );

    expect(order.discounts[0]).toMatchObject({
      givenBy: { id: cashier.staffId },
      approvedBy: { id: manager.staffId },
    });
  });

  it('counts a wrong PIN against the manager', async () => {
    const bill = await billWith(2);
    const body = percent(2000, approvedBy(manager, '9999'));
    const response = await give(bill.id, body);

    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe('auth.invalid_pin');

    const person = await testDb.db.staff.findUniqueOrThrow({
      where: { id: manager.staffId },
    });

    expect(person.failedPinCount).toBe(1);
    expect(await countDiscounts()).toBe(0);
  });

  it('refuses an approver whose own limit is too low', async () => {
    const bill = await billWith(2);
    const response = await give(bill.id, percent(6000, approvedBy(manager)));

    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe('discount.over_limit');
  });

  it('refuses an approver who may not discount, or of another branch', async () => {
    const bill = await billWith(2);
    const stranger = await signIn(
      [...EDIT, 'bill.discount'],
      await createBranch(testDb.db),
    );
    const byCaptain = await give(bill.id, percent(2000, approvedBy(captain)));
    const byStranger = await give(bill.id, percent(2000, approvedBy(stranger)));

    expect(byCaptain.status).toBe(403);
    expect(byStranger.status).toBe(401);
    expect(await countDiscounts()).toBe(0);
  });

  it('lets someone without bill.discount finish with a manager PIN', async () => {
    const bill = await billWith(2);

    expect(await errorCode(await give(bill.id, percent(100), captain))).toBe(
      'discount.needs_approval',
    );

    const body = percent(100, approvedBy(manager));

    expect((await give(bill.id, body, captain)).status).toBe(201);
  });

  it('covers all the discounts of a bill together', async () => {
    const bill = await billWith(10, 10);
    const [first, second] = bill.lines;

    // ₹100 off one dish is the whole flat limit
    await given(await give(bill.id, flat(10_000, { lineId: first!.id })));

    const another = await give(bill.id, flat(100, { lineId: second!.id }));

    expect(await errorCode(another)).toBe('discount.needs_approval');
  });

  it('counts a percent on a dish within the percent of the bill', async () => {
    const bill = await billWith(1, 1);

    await given(
      await give(bill.id, percent(1000, { lineId: bill.lines[0]!.id })),
    );
    await given(
      await give(bill.id, percent(1000, { lineId: bill.lines[1]!.id })),
    );

    const onTop = await give(bill.id, percent(500));

    expect(await errorCode(onTop)).toBe('discount.needs_approval');
  });

  it('cannot be got round on an empty bill', async () => {
    const bill = await billWith();

    expect((await give(bill.id, flat(5000))).status).toBe(400);
    expect(await errorCode(await give(bill.id, percent(5000)))).toBe(
      'discount.too_large',
    );
  });

  it('refuses a flat amount above what it comes off', async () => {
    const bill = await billWith(1, 5);
    const onLine = flat(10_001, { lineId: bill.lines[0]!.id });

    expect(await errorCode(await give(bill.id, onLine, manager))).toBe(
      'discount.too_large',
    );
    expect((await give(bill.id, flat(60_001), manager)).status).toBe(400);
  });

  it('refuses taking dishes off when that would leave too much off', async () => {
    const bill = await billWith(12, 1);
    const [big, small] = bill.lines;
    const order = await given(await give(bill.id, flat(10_000)));
    const lower = await call(
      'PATCH',
      `/orders/${bill.id}/lines/${big!.id}`,
      { quantity: 1 },
      captain,
    );
    const gone = await call(
      'DELETE',
      `/orders/${bill.id}/lines/${big!.id}`,
      undefined,
      captain,
    );

    expect([lower.status, gone.status]).toEqual([409, 409]);
    expect(await errorCode(gone)).toBe('discount.remove_first');

    const unchanged = await call('GET', `/orders/${bill.id}`);

    expect(((await unchanged.json()) as IOrder).totals).toEqual(order.totals);

    const path = `/orders/${bill.id}/lines/${small!.id}`;
    // A captain may give no discount, so may not make one a bigger share
    const byCaptain = await call('DELETE', path, undefined, captain);
    const fine = await call('DELETE', path);

    expect(await errorCode(byCaptain)).toBe('discount.remove_first');
    expect(fine.status).toBe(200);
  });

  it('leaves no flat amount waiting on an emptied bill', async () => {
    const bill = await billWith(10);

    await given(await give(bill.id, flat(10_000)));

    const emptied = await call(
      'DELETE',
      `/orders/${bill.id}/lines/${bill.lines[0]!.id}`,
    );

    expect(await errorCode(emptied)).toBe('discount.remove_first');
  });

  it('still allows a change that leaves the share alone', async () => {
    const bill = await billWith(2, 1);

    await given(await give(bill.id, percent(1000)));
    await testDb.db.setting.updateMany({
      where: { key: 'discount.limits' },
      data: { value: '{}' },
    });

    const response = await call(
      'DELETE',
      `/orders/${bill.id}/lines/${bill.lines[1]!.id}`,
    );

    expect(response.status).toBe(200);
  });

  const setQuantity = (orderId: string, lineId: string, quantity: number) =>
    call('PATCH', `/orders/${orderId}/lines/${lineId}`, { quantity });

  it('stops stacked percents growing with the quantity', async () => {
    const bill = await billWith(1, 10);
    const lineId = bill.lines[0]!.id;

    await given(await give(bill.id, percent(1000, { lineId })));
    await given(await give(bill.id, percent(900)));

    expect(await errorCode(await setQuantity(bill.id, lineId, 50))).toBe(
      'discount.remove_first',
    );
  });

  const addDishes = async (orderId: string, quantity: number) => {
    const response = await call('POST', `/orders/${orderId}/lines`, {
      lineId: newId(),
      variantId,
      quantity,
    });

    return (await response.json()) as IOrder;
  };

  it('keeps a large percent at its rupees until a PIN gives it again', async () => {
    const bill = await billWith(1);
    const half = await given(
      await give(bill.id, percent(5000, approvedBy(manager))),
    );
    const more = await addDishes(bill.id, 50);

    expect(more.totals.discountPaise).toBe(half.totals.discountPaise);
    expect((await give(bill.id, percent(5000))).status).toBe(403);

    const again = await given(
      await give(bill.id, percent(5000, approvedBy(manager))),
    );

    expect(again.discounts).toHaveLength(1);
    expect(again.totals.discountPaise).toBe(255_000);
  });

  it('lets a dish added after a capped discount be taken off again', async () => {
    const bill = await billWith(1);

    await given(await give(bill.id, percent(5000, approvedBy(manager))));

    const added = (await addDishes(bill.id, 10)).lines.at(-1)!;
    const path = `/orders/${bill.id}/lines/${added.id}`;

    expect((await setQuantity(bill.id, added.id, 2)).status).toBe(200);
    expect((await call('DELETE', path, undefined, captain)).status).toBe(200);
  });

  it('caps a small percent that stacks past the cashier limit', async () => {
    const bill = await billWith(1);
    const lineId = bill.lines[0]!.id;

    await given(await give(bill.id, percent(1000, { lineId })));
    await given(await give(bill.id, percent(1000, approvedBy(manager))));

    const more = (await (
      await setQuantity(bill.id, lineId, 50)
    ).json()) as IOrder;

    // 10% of the dishes, and the ₹9 the manager approved
    expect(more.totals?.discountPaise).toBe(50_900);
  });

  it('keeps capped discounts together within the approver limit', async () => {
    const bill = await billWith(10, 14);
    const [big, small] = bill.lines;

    await given(
      await give(
        bill.id,
        percent(4000, { lineId: big!.id, ...approvedBy(manager) }),
      ),
    );
    await given(await give(bill.id, percent(4000, approvedBy(manager))));

    const response = await call(
      'DELETE',
      `/orders/${bill.id}/lines/${small!.id}`,
      undefined,
      captain,
    );

    expect(await errorCode(response)).toBe('discount.remove_first');
  });

  it('lets a percent within the cashier limit cover added dishes', async () => {
    const bill = await billWith(1);

    await given(await give(bill.id, percent(1000)));

    expect((await addDishes(bill.id, 4)).totals.discountPaise).toBe(5000);
  });

  it('wants dishes on the bill before a large percent', async () => {
    const bill = await billWith();
    const response = await give(bill.id, percent(5000, approvedBy(manager)));

    expect(await errorCode(response)).toBe('discount.too_large');
  });

  it('allows more of a dish with an approved percent, at the same rupees', async () => {
    const bill = await billWith(1, 10);
    const lineId = bill.lines[0]!.id;

    await given(
      await give(bill.id, percent(4000, { lineId, ...approvedBy(manager) })),
    );

    expect((await setQuantity(bill.id, lineId, 50)).status).toBe(200);
  });

  it('does not lend a small approval to the whole bill', async () => {
    const bill = await billWith(9, 1, 1);

    await given(await give(bill.id, flat(10_000)));
    await given(
      await give(
        bill.id,
        percent(1500, { lineId: bill.lines[2]!.id, ...approvedBy(manager) }),
      ),
    );

    expect(
      await errorCode(await setQuantity(bill.id, bill.lines[0]!.id, 1)),
    ).toBe('discount.remove_first');
  });

  it('cannot hide discounts behind an approved dish and remove it', async () => {
    const bill = await billWith(2, 8, 20);
    const [, plain, dear] = bill.lines;
    const path = (lineId: string) => `/orders/${bill.id}/lines/${lineId}`;

    // The flat is within 10% of the first two lines; the third comes after
    await call('DELETE', path(dear!.id));
    await given(await give(bill.id, flat(10_000)));

    const added = await call('POST', `/orders/${bill.id}/lines`, {
      lineId: newId(),
      variantId,
      quantity: 100,
    });
    const big = ((await added.json()) as IOrder).lines.at(-1)!;

    expect((await call('DELETE', path(plain!.id))).status).toBe(200);
    await given(
      await give(
        bill.id,
        percent(5000, { lineId: big.id, ...approvedBy(manager) }),
      ),
    );

    expect(await errorCode(await call('DELETE', path(big.id)))).toBe(
      'discount.remove_first',
    );
    expect(await errorCode(await setQuantity(bill.id, big.id, 1))).toBe(
      'discount.remove_first',
    );
  });

  it('takes a dish discount away with its dish', async () => {
    const bill = await billWith(1, 1);
    const lineId = bill.lines[0]!.id;

    await given(await give(bill.id, percent(1000, { lineId })));

    const response = await call('DELETE', `/orders/${bill.id}/lines/${lineId}`);

    expect(((await response.json()) as IOrder).discounts).toEqual([]);
    expect(await countDiscounts()).toBe(0);
    expect((await give(bill.id, percent(1000, { lineId }))).status).toBe(404);

    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { action: 'order.line.remove' },
    });

    expect(audit.before).toContain('Regular customer');
  });
});

describe('a discount sent again, and refused bills', () => {
  it('adds it once, even after it was removed', async () => {
    const bill = await billWith(2);
    const body = percent(1000);
    const order = await given(await give(bill.id, body));
    const again = await give(bill.id, body);

    expect(again.status).toBe(200);

    await remove(bill.id, order.discounts[0]!.id);

    expect((await give(bill.id, body)).status).toBe(200);
    expect(await countDiscounts()).toBe(0);
  });

  it('refuses the id of another bill', async () => {
    const first = await billWith(1);
    const second = await billWith(1);
    const body = percent(1000);

    await given(await give(first.id, body));

    expect((await give(second.id, body)).status).toBe(409);
  });

  it('wants a reason and a sensible value', async () => {
    const bill = await billWith(1);

    for (const body of [
      percent(1000, { reason: '  ' }),
      percent(10_001),
      percent(0),
      flat(10_000_000_000),
    ]) {
      expect((await give(bill.id, body, manager)).status).toBe(400);
    }
  });

  it('takes one on a held bill and none on a closed one', async () => {
    const bill = await billWith(1);

    await call('POST', `/orders/${bill.id}/hold`);
    await given(await give(bill.id, percent(1000)));
    await testDb.db.order.update({
      where: { id: bill.id },
      data: { status: 'billed' },
    });

    expect(await errorCode(await give(bill.id, percent(500)))).toBe(
      'order.closed',
    );
  });

  it('does not reach another branch', async () => {
    const bill = await billWith(1);
    const stranger = await signIn(
      [...EDIT, 'bill.discount'],
      await createBranch(testDb.db),
    );

    expect((await give(bill.id, percent(100), stranger)).status).toBe(404);
  });

  it('needs bill.edit', async () => {
    const bill = await billWith(1);
    const viewer = await signIn(['bill.create', 'bill.discount']);

    expect((await give(bill.id, percent(100), viewer)).status).toBe(403);
  });
});

describe('removing a discount', () => {
  it('brings the totals back, once', async () => {
    const bill = await billWith(2);
    const order = await given(await give(bill.id, percent(1000)));
    const discountId = order.discounts[0]!.id;
    const response = await remove(bill.id, discountId);

    expect(((await response.json()) as IOrder).totals).toEqual(bill.totals);
    expect((await remove(bill.id, discountId)).status).toBe(200);
    expect(
      await testDb.db.auditLog.count({
        where: { action: 'order.discount.remove' },
      }),
    ).toBe(1);
  });

  it('needs a manager PIN from someone who did not give it', async () => {
    const bill = await billWith(2);
    const order = await given(await give(bill.id, percent(1000)));
    const discountId = order.discounts[0]!.id;
    const alone = await remove(bill.id, discountId, {}, captain);

    expect(await errorCode(alone)).toBe('discount.needs_approval');

    const approved = await remove(
      bill.id,
      discountId,
      approvedBy(manager),
      captain,
    );

    expect(approved.status).toBe(200);
    expect(await countDiscounts()).toBe(0);
  });
});

describe('what is recorded', () => {
  it('keeps the cap of a removed discount in the audit log', async () => {
    const bill = await billWith(2);
    const body = percent(5000, approvedBy(manager));

    await given(await give(bill.id, body));
    await remove(bill.id, body.id);

    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { action: 'order.discount.remove' },
    });

    expect(audit.before).toContain('"capPaise":10000');
  });

  it('keeps the replaced discount in the audit log', async () => {
    const bill = await billWith(2);

    await given(await give(bill.id, percent(4000, approvedBy(manager))));
    await given(await give(bill.id, percent(500)));

    const audits = await testDb.db.auditLog.findMany({
      where: { action: 'order.discount.add' },
      orderBy: { id: 'asc' },
    });

    expect(audits[1]!.before).toContain('4000');
  });

  it('audits and announces each change, and keeps no PIN', async () => {
    const bill = await billWith(2);
    const order = await given(
      await give(bill.id, percent(2000, approvedBy(manager, '1234'))),
    );

    await remove(bill.id, order.discounts[0]!.id);

    const audits = await testDb.db.auditLog.findMany({
      where: { action: { startsWith: 'order.discount.' } },
    });

    expect(audits.map((row) => row.action)).toEqual([
      'order.discount.add',
      'order.discount.remove',
    ]);
    expect(audits[0]!.after).toContain(manager.staffId);
    expect(audits[1]!.before).toContain('Regular customer');
    expect(JSON.stringify(audits)).not.toMatch(/approverPin|"1234"/);
    expect(
      await testDb.db.event.count({ where: { type: 'bill.updated' } }),
    ).toBe(2);
    expect(await testDb.db.clientRequest.count()).toBe(0);
  });
});
