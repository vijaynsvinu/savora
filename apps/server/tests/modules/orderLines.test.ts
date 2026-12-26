import {
  DEVICE_TOKEN_HEADER,
  newId,
  WEEKDAYS,
  type IOrder,
  type ISignInResponse,
  type TPermission,
} from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { toServingDays } from '../../src/modules/menu/serving';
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
let refs: { categoryId: string; taxRateId: string; stationId: string };
let dosa: { itemId: string; variantIds: string[] };
let coffee: { itemId: string; variantIds: string[] };
let codeNumber = 0;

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

async function createDish(name: string, sizes: [string, number][]) {
  codeNumber += 1;

  const item = await testDb.db.menuItem.create({
    data: {
      ...refs,
      code: `D${codeNumber}`,
      name,
      foodType: 'veg',
      variants: {
        create: sizes.map(([size, pricePaise], sortOrder) => ({
          name: size,
          pricePaise,
          sortOrder,
          isDefault: sortOrder === 0,
        })),
      },
    },
    include: { variants: { orderBy: { sortOrder: 'asc' } } },
  });

  return { itemId: item.id, variantIds: item.variants.map((one) => one.id) };
}

function post(path: string, body: object, headers = cashier) {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

async function openBill(orderType = 'token'): Promise<IOrder> {
  const response = await post('/orders', { id: newId(), orderType });

  return (await response.json()) as IOrder;
}

function add(
  orderId: string,
  variantId: string,
  changes: object = {},
  headers = cashier,
) {
  return post(
    `/orders/${orderId}/lines`,
    { lineId: newId(), variantId, quantity: 1, ...changes },
    headers,
  );
}

async function added(
  orderId: string,
  variantId: string,
  changes: object = {},
): Promise<IOrder> {
  const response = await add(orderId, variantId, changes);

  expect(response.status).toBe(201);

  return (await response.json()) as IOrder;
}

async function errorCode(response: Response): Promise<string> {
  return (await readErrorBody(response)).error.code;
}

async function countRows(): Promise<number[]> {
  return Promise.all([
    testDb.db.orderLine.count(),
    testDb.db.auditLog.count({ where: { action: 'order.line.add' } }),
    testDb.db.event.count({ where: { type: 'bill.item_added' } }),
  ]);
}

async function saveTax(changes: object): Promise<void> {
  await testDb.db.setting.create({
    data: {
      branchId,
      key: 'tax.setup',
      value: JSON.stringify({
        gstScheme: 'regular',
        priceMode: 'exclusive',
        roundOff: 'nearest_rupee',
        ...changes,
      }),
    },
  });
}

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  cashier = await signIn(['bill.create', 'bill.edit', 'payment.take']);
  refs = {
    categoryId: (await testDb.db.category.create({ data: { name: 'Tiffin' } }))
      .id,
    taxRateId: (
      await testDb.db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
    ).id,
    stationId: (
      await testDb.db.station.create({ data: { branchId, name: 'Kitchen' } })
    ).id,
  };
  dosa = await createDish('Masala Dosa', [['Regular', 8000]]);
  coffee = await createDish('Filter Coffee', [
    ['Small', 3000],
    ['Large', 4500],
  ]);
  await post('/shifts', { openingCashPaise: 0 });
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('adding a dish to a bill', () => {
  it('BE-01 adds lines and works out the totals', async () => {
    const bill = await openBill();

    await added(bill.id, dosa.variantIds[0]!, { quantity: 2 });

    const order = await added(bill.id, coffee.variantIds[0]!, {
      quantity: 2,
      note: '  less sugar  ',
    });

    expect(order.lines.map((line) => [line.itemName, line.note])).toEqual([
      ['Masala Dosa', null],
      ['Filter Coffee, Small', 'less sugar'],
    ]);
    expect(order.totals).toMatchObject({
      subtotalPaise: 22000,
      cgstPaise: 550,
      sgstPaise: 550,
      roundOffPaise: 0,
      totalPaise: 23100,
    });
    expect(order.unsentCount).toBe(4);
    expect(await countRows()).toEqual([2, 2, 2]);
  });

  it("BE-04 uses the branch's saved tax settings, on reading too", async () => {
    await saveTax({ priceMode: 'inclusive', roundOff: 'none' });

    const bill = await openBill();
    const order = await added(bill.id, dosa.variantIds[0]!);
    const read = await fetch(`${server.baseUrl}/api/v1/orders/${bill.id}`, {
      headers: cashier,
    });

    expect(order.totals.totalPaise).toBe(8000);
    expect(order.totals.taxableValuePaise).toBe(7620);
    expect(((await read.json()) as IOrder).totals).toEqual(order.totals);
  });

  it.each(['composition', 'none'])(
    'BE-16 adds no tax when GST is %s',
    async (gstScheme) => {
      await saveTax({ gstScheme });

      const bill = await openBill();
      const order = await added(bill.id, dosa.variantIds[0]!);

      expect(order.lines[0]!.taxRateBp).toBe(0);
      expect(order.totals).toMatchObject({
        cgstPaise: 0,
        sgstPaise: 0,
        totalPaise: 8000,
      });
    },
  );

  it('keeps the tax settings the bill was opened with', async () => {
    const bill = await openBill();

    await added(bill.id, dosa.variantIds[0]!);
    await saveTax({ gstScheme: 'composition', priceMode: 'inclusive' });

    const order = await added(bill.id, dosa.variantIds[0]!);

    expect(order.lines.map((line) => line.taxRateBp)).toEqual([500, 500]);
    expect(order.totals.totalPaise).toBe(16800);
    expect((await openBill()).totals.totalPaise).toBe(0);
  });

  it('prices by branch and order type, and keeps that price', async () => {
    const variantId = dosa.variantIds[0]!;

    await testDb.db.priceOverride.create({
      data: { variantId, orderType: 'parcel', pricePaise: 8500 },
    });

    const parcel = await openBill('parcel');
    const token = await openBill();
    const before = await added(parcel.id, variantId);

    expect(before.lines[0]!.unitPricePaise).toBe(8500);
    expect((await added(token.id, variantId)).lines[0]!.unitPricePaise).toBe(
      8000,
    );

    await testDb.db.priceOverride.create({
      data: { variantId, branchId, orderType: 'parcel', pricePaise: 9900 },
    });

    const after = await added(parcel.id, variantId);

    expect(after.lines.map((line) => line.unitPricePaise)).toEqual([
      8500, 9900,
    ]);
  });

  it('keeps the event free of the customer and names who added', async () => {
    const response = await post('/orders', {
      id: newId(),
      orderType: 'delivery',
      customerPhone: '9876543210',
      customerName: 'Meena',
      deliveryAddress: '12 Temple Street',
    });
    const bill = (await response.json()) as IOrder;
    const captain = await signIn(['bill.edit']);

    const answer = await add(bill.id, dosa.variantIds[0]!, {}, captain);

    expect(answer.status).toBe(201);
    // bill.edit alone does not show who the delivery is for
    expect(await answer.text()).not.toMatch(/9876543210|Meena|Temple/);

    const event = await testDb.db.event.findFirstOrThrow({
      where: { type: 'bill.item_added' },
    });
    const log = await testDb.db.auditLog.findFirstOrThrow({
      where: { action: 'order.line.add' },
    });

    expect(event.payload).not.toMatch(/9876543210|Meena|Temple/);
    expect(JSON.parse(event.payload).byName).not.toBe(bill.createdBy.name);
    expect(JSON.stringify(log)).not.toMatch(/9876543210|Meena|Temple/);
  });

  it('adds a line once when it is sent twice, even after it sells out', async () => {
    const bill = await openBill();
    const lineId = newId();

    await added(bill.id, dosa.variantIds[0]!, { lineId });
    await testDb.db.branchItem.create({
      data: { branchId, itemId: dosa.itemId, isAvailable: false },
    });
    await testDb.db.order.update({
      where: { id: bill.id },
      data: { status: 'billed' },
    });

    const again = await add(bill.id, dosa.variantIds[0]!, { lineId });

    expect(again.status).toBe(200);
    expect(((await again.json()) as IOrder).lines).toHaveLength(1);
    expect(await countRows()).toEqual([1, 1, 1]);
  });

  it('refuses a line id used on another bill', async () => {
    const first = await openBill();
    const second = await openBill();
    const lineId = newId();

    await added(first.id, dosa.variantIds[0]!, { lineId });

    const response = await add(second.id, dosa.variantIds[0]!, { lineId });

    expect(await errorCode(response)).toBe('request.id_reused');
    expect(await countRows()).toEqual([1, 1, 1]);
  });

  it('saves both dishes when two people add at once (CL-01)', async () => {
    const bill = await openBill();
    const other = await signIn(['bill.edit']);
    const responses = await Promise.all([
      add(bill.id, dosa.variantIds[0]!),
      add(bill.id, dosa.variantIds[0]!, {}, other),
    ]);

    expect(responses.map((one) => one.status)).toEqual([201, 201]);
    expect(await countRows()).toEqual([2, 2, 2]);
  });

  it('takes a dish on a held bill (CL-10)', async () => {
    const bill = await openBill();

    await testDb.db.order.update({
      where: { id: bill.id },
      data: { status: 'held' },
    });

    expect((await add(bill.id, dosa.variantIds[0]!)).status).toBe(201);
  });

  it.each(['billed', 'cancelled'])('refuses a %s bill', async (status) => {
    const bill = await openBill();

    await testDb.db.order.update({
      where: { id: bill.id },
      data: { status },
    });

    const response = await add(bill.id, dosa.variantIds[0]!);

    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe('order.closed');
    expect(await countRows()).toEqual([0, 0, 0]);
  });

  it.each([
    [
      'a sold out dish',
      () =>
        testDb.db.branchItem.create({
          data: { branchId, itemId: dosa.itemId, isAvailable: false },
        }),
      'dish.unavailable',
    ],
    [
      'a dish hidden in this branch',
      () =>
        testDb.db.branchItem.create({
          data: { branchId, itemId: dosa.itemId, isHidden: true },
        }),
      'dish.unavailable',
    ],
    [
      'a removed size',
      () =>
        testDb.db.itemVariant.update({
          where: { id: dosa.variantIds[0]! },
          data: { deletedAt: new Date() },
        }),
      'dish.unavailable',
    ],
    [
      'a dish outside its serving days',
      () => {
        // Neither today nor yesterday in India
        const today = new Date(Date.now() + 330 * 60_000).getUTCDay();

        return testDb.db.menuItem.update({
          where: { id: dosa.itemId },
          data: { servingDays: toServingDays([WEEKDAYS[today % 7]!]) },
        });
      },
      'dish.not_served_now',
    ],
  ])('refuses %s', async (_name, arrange, code) => {
    const bill = await openBill();

    await arrange();

    const response = await add(bill.id, dosa.variantIds[0]!);

    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe(code);
    expect(await countRows()).toEqual([0, 0, 0]);
  });

  it('refuses a dish with a required add-on, and a combo', async () => {
    const bill = await openBill();
    const group = await testDb.db.addonGroup.create({
      data: { name: 'Chutney', minPick: 1, maxPick: 1 },
    });

    await testDb.db.itemAddonGroup.create({
      data: { itemId: dosa.itemId, groupId: group.id },
    });
    await testDb.db.menuItem.update({
      where: { id: coffee.itemId },
      data: { isCombo: true },
    });

    for (const variantId of [dosa.variantIds[0]!, coffee.variantIds[0]!]) {
      expect((await add(bill.id, variantId)).status).toBe(400);
    }

    expect(await countRows()).toEqual([0, 0, 0]);
  });

  it.each([
    ['no quantity', { quantity: undefined }],
    ['a quantity of zero', { quantity: 0 }],
    ['a quantity over 999', { quantity: 1000 }],
    ['half a dish', { quantity: 1.5 }],
    ['a long note', { note: 'x'.repeat(201) }],
    ['a price from the device', { unitPricePaise: 1 }],
  ])('refuses %s with 400', async (_name, changes) => {
    const bill = await openBill();

    expect((await add(bill.id, dosa.variantIds[0]!, changes)).status).toBe(400);
    expect(await countRows()).toEqual([0, 0, 0]);
  });

  it("does not reach another branch's bill, and needs bill.edit", async () => {
    const bill = await openBill();
    const elsewhere = await signIn(
      ['bill.edit'],
      await createBranch(testDb.db),
    );
    const viewer = await signIn(['bill.create']);

    expect(
      (await add(bill.id, dosa.variantIds[0]!, {}, elsewhere)).status,
    ).toBe(404);
    expect((await add(bill.id, dosa.variantIds[0]!, {}, viewer)).status).toBe(
      403,
    );
    expect(await countRows()).toEqual([0, 0, 0]);
  });
});
