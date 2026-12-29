import {
  DEVICE_TOKEN_HEADER,
  newId,
  SOCKET_EVENTS,
  WEEKDAYS,
  type IOrder,
  type ISignInResponse,
  type TPermission,
} from '@savora/shared';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSocketAuthenticator } from '../../src/lib/deviceAuth';
import { setEventEmitter } from '../../src/lib/events';
import { registerRealtime } from '../../src/lib/realtime';
import { toServingDays } from '../../src/modules/menu/serving';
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

describe('add-ons and combos', () => {
  /** A group on the dosa: extra butter at 15 rupees, pick within the given limits. */
  async function createAddons(minPick: number, maxPick: number) {
    const group = await testDb.db.addonGroup.create({
      data: {
        name: 'Extras',
        minPick,
        maxPick,
        addons: { create: [{ name: 'Extra butter', pricePaise: 1500 }] },
        items: { create: { itemId: dosa.itemId } },
      },
      include: { addons: true },
    });

    return group.addons[0]!.id;
  }

  /** A 120 rupee combo: the dosa, and a drink that is free or 30 rupees more. */
  async function createCombo() {
    const combo = await createDish('Breakfast', [['Regular', 12000]]);
    const lassi = await createDish('Mango Lassi', [['Regular', 6000]]);

    await testDb.db.menuItem.update({
      where: { id: combo.itemId },
      data: { isCombo: true },
    });
    await testDb.db.comboComponent.create({
      data: {
        comboItemId: combo.itemId,
        variantId: dosa.variantIds[0]!,
        quantity: 1,
      },
    });

    const group = await testDb.db.comboChoiceGroup.create({
      data: {
        comboItemId: combo.itemId,
        name: 'Drink',
        minPick: 1,
        maxPick: 1,
        options: {
          create: [
            { variantId: coffee.variantIds[0]!, sortOrder: 0 },
            {
              variantId: lassi.variantIds[0]!,
              extraPricePaise: 3000,
              sortOrder: 1,
            },
          ],
        },
      },
      include: { options: { orderBy: { sortOrder: 'asc' } } },
    });

    return {
      ...combo,
      lassi,
      free: group.options[0]!.id,
      paid: group.options[1]!.id,
    };
  }

  it('BE-10 makes add-ons part of the unit price', async () => {
    const butter = await createAddons(0, 2);
    const bill = await openBill();

    await added(bill.id, dosa.variantIds[0]!, {
      quantity: 3,
      addons: [{ addonId: butter, quantity: 1 }],
    });

    const order = await added(bill.id, coffee.variantIds[0]!, { quantity: 3 });

    expect(order.lines[0]).toMatchObject({
      unitPricePaise: 9500,
      addons: [{ name: 'Extra butter', quantity: 1, pricePaise: 1500 }],
      choices: [],
    });
    expect(order.totals).toMatchObject({
      subtotalPaise: 37500,
      cgstPaise: 938,
      sgstPaise: 938,
      roundOffPaise: 24,
      totalPaise: 39400,
    });
  });

  it('BE-09 prices a combo with the extra of what was picked', async () => {
    const combo = await createCombo();
    const bill = await openBill();

    await added(bill.id, combo.variantIds[0]!, {
      quantity: 2,
      choices: [combo.paid],
    });

    const order = await added(bill.id, combo.variantIds[0]!, {
      choices: [combo.free],
    });

    expect(order.lines.map((line) => line.unitPricePaise)).toEqual([
      15000, 12000,
    ]);
    expect(order.lines[0]!.choices).toEqual([
      { name: 'Mango Lassi', extraPricePaise: 3000 },
    ]);
    expect(order.lines[1]!.choices).toEqual([
      { name: 'Filter Coffee, Small', extraPricePaise: 0 },
    ]);
    expect(order.totals.totalPaise).toBe(44100);
    expect(
      await testDb.db.orderLineChoice.findMany({
        orderBy: { id: 'asc' },
        select: { variantId: true },
      }),
    ).toEqual([
      { variantId: combo.lassi.variantIds[0] },
      { variantId: coffee.variantIds[0] },
    ]);
    expect(order.tax).toMatchObject({ priceMode: 'exclusive' });
  });

  it('keeps the add-on price a line was sold at', async () => {
    const butter = await createAddons(0, 2);
    const bill = await openBill();
    const lineId = newId();
    const picks = { lineId, addons: [{ addonId: butter, quantity: 2 }] };

    await added(bill.id, dosa.variantIds[0]!, picks);
    await testDb.db.addon.update({
      where: { id: butter },
      data: { pricePaise: 9900, name: 'Butter', deletedAt: new Date() },
    });

    const again = await add(bill.id, dosa.variantIds[0]!, picks);
    const order = (await again.json()) as IOrder;

    expect(again.status).toBe(200);
    expect(order.lines[0]).toMatchObject({
      unitPricePaise: 11000,
      addons: [{ name: 'Extra butter', quantity: 2, pricePaise: 1500 }],
    });
    expect(await testDb.db.orderLineAddon.count()).toBe(1);
  });

  it.each([
    ['too few from a required group', 1, 1, () => []],
    [
      'more than the most',
      0,
      1,
      (id: string) => [{ addonId: id, quantity: 2 }],
    ],
    ['an add-on of no group', 0, 1, () => [{ addonId: newId(), quantity: 1 }]],
    [
      'the same add-on listed twice',
      0,
      2,
      (id: string) => [
        { addonId: id, quantity: 1 },
        { addonId: id, quantity: 1 },
      ],
    ],
  ])('refuses %s', async (_name, minPick, maxPick, picks) => {
    const butter = await createAddons(minPick, maxPick);
    const bill = await openBill();
    const response = await add(bill.id, dosa.variantIds[0]!, {
      addons: picks(butter),
    });

    expect(response.status).toBe(400);
    expect(await countRows()).toEqual([0, 0, 0]);
  });

  it('refuses an add-on of another dish', async () => {
    const butter = await createAddons(0, 1);
    const bill = await openBill();
    const response = await add(bill.id, coffee.variantIds[0]!, {
      addons: [{ addonId: butter, quantity: 1 }],
    });

    expect(response.status).toBe(400);
  });

  it('refuses wrong combo picks, and picks on a plain dish', async () => {
    const combo = await createCombo();
    const bill = await openBill();
    const wrong = [
      [combo.variantIds[0]!, []],
      [combo.variantIds[0]!, [combo.free, combo.paid]],
      [combo.variantIds[0]!, [combo.free, combo.free]],
      [combo.variantIds[0]!, [newId()]],
      [dosa.variantIds[0]!, [combo.free]],
    ] as const;

    for (const [variantId, choices] of wrong) {
      expect((await add(bill.id, variantId, { choices })).status).toBe(400);
    }

    expect(await countRows()).toEqual([0, 0, 0]);
  });

  it('refuses a combo with a sold out dish, fixed or picked', async () => {
    const combo = await createCombo();
    const bill = await openBill();

    await testDb.db.branchItem.create({
      data: { branchId, itemId: combo.lassi.itemId, isAvailable: false },
    });

    const picked = await add(bill.id, combo.variantIds[0]!, {
      choices: [combo.paid],
    });

    expect(await errorCode(picked)).toBe('dish.unavailable');
    expect(
      (await add(bill.id, combo.variantIds[0]!, { choices: [combo.free] }))
        .status,
    ).toBe(201);

    await testDb.db.branchItem.create({
      data: { branchId, itemId: dosa.itemId, isAvailable: false },
    });

    const fixed = await add(bill.id, combo.variantIds[0]!, {
      choices: [combo.free],
    });

    expect(await errorCode(fixed)).toBe('dish.unavailable');
  });

  it('refuses a dish and a combo outside their serving days', async () => {
    const combo = await createCombo();
    const bill = await openBill();
    // Neither today nor yesterday in India
    const today = new Date(Date.now() + 330 * 60_000).getUTCDay();

    await testDb.db.menuItem.updateMany({
      where: { id: { in: [combo.itemId, coffee.itemId] } },
      data: { servingDays: toServingDays([WEEKDAYS[today % 7]!]) },
    });

    const response = await add(bill.id, combo.variantIds[0]!, {
      choices: [combo.free],
    });

    expect(await errorCode(response)).toBe('dish.not_served_now');
    expect(await errorCode(await add(bill.id, coffee.variantIds[0]!))).toBe(
      'dish.not_served_now',
    );
  });
});

describe('changing and removing a line', () => {
  /** A bill with 2 dosas and 1 small coffee. */
  async function openOrder() {
    const bill = await openBill();
    const lineId = newId();

    await added(bill.id, dosa.variantIds[0]!, { lineId, quantity: 2 });
    await added(bill.id, coffee.variantIds[0]!);

    return { bill, lineId, path: `/orders/${bill.id}/lines/${lineId}` };
  }

  function change(path: string, body: object, headers = cashier) {
    return fetch(`${server.baseUrl}/api/v1${path}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body),
    });
  }

  function remove(path: string, headers = cashier) {
    return fetch(`${server.baseUrl}/api/v1${path}`, {
      method: 'DELETE',
      headers,
    });
  }

  async function changes(): Promise<number[]> {
    return Promise.all([
      testDb.db.auditLog.count({
        where: { action: { in: ['order.line.change', 'order.line.remove'] } },
      }),
      testDb.db.event.count({ where: { type: 'bill.item_changed' } }),
    ]);
  }

  async function setSent(lineId: string, sentQuantity: number) {
    await testDb.db.orderLine.update({
      where: { id: lineId },
      data: { sentQuantity },
    });
  }

  it('sets the quantity and note, and a resend changes nothing', async () => {
    const { path } = await openOrder();
    const body = { quantity: 3, note: '  no onion  ' };

    await change(path, body);

    const again = await change(path, body);
    const order = (await again.json()) as IOrder;

    expect(again.status).toBe(200);
    expect(order.lines[0]).toMatchObject({ quantity: 3, note: 'no onion' });
    expect(order.unsentCount).toBe(4);
    expect(order.totals.totalPaise).toBe(28400);
    expect(await changes()).toEqual([1, 1]);

    const cleared = (await (await change(path, { note: '' })).json()) as IOrder;

    expect(cleared.lines[0]).toMatchObject({ quantity: 3, note: null });
  });

  it('removes a line once, and adding it again does not bring it back', async () => {
    const { bill, lineId, path } = await openOrder();

    await remove(path);

    const again = await remove(path);
    const order = (await again.json()) as IOrder;

    expect(again.status).toBe(200);
    expect(order.lines.map((line) => line.itemName)).toEqual([
      'Filter Coffee, Small',
    ]);
    expect(order.totals.totalPaise).toBe(3200);
    expect(await changes()).toEqual([1, 1]);

    const resent = await add(bill.id, dosa.variantIds[0]!, { lineId });

    expect(resent.status).toBe(200);
    expect(((await resent.json()) as IOrder).lines).toHaveLength(1);
    expect((await change(path, { quantity: 1 })).status).toBe(404);
    expect(await testDb.db.orderLine.count()).toBe(2);
  });

  it('keeps what has gone to the kitchen', async () => {
    const { lineId, path } = await openOrder();

    await setSent(lineId, 2);

    for (const response of [
      await change(path, { quantity: 1 }),
      await change(path, { note: 'spicy' }),
      await remove(path),
    ]) {
      expect(response.status).toBe(409);
      expect(await errorCode(response)).toBe('line.sent');
    }

    expect(await changes()).toEqual([0, 0]);

    const more = (await (await change(path, { quantity: 3 })).json()) as IOrder;

    expect(more.lines[0]).toMatchObject({ quantity: 3, sentQuantity: 2 });
    // Back down to what was sent
    expect((await change(path, { quantity: 2 })).status).toBe(200);
  });

  it.each(['billed', 'cancelled'])(
    'refuses every change to a %s bill',
    async (status) => {
      const { bill, path } = await openOrder();

      await testDb.db.order.update({
        where: { id: bill.id },
        data: { status },
      });

      for (const response of [
        await add(bill.id, dosa.variantIds[0]!),
        await change(path, { quantity: 5 }),
        await remove(path),
      ]) {
        expect(response.status).toBe(409);
        expect(await errorCode(response)).toBe('order.closed');
      }

      expect(await changes()).toEqual([0, 0]);
      expect(await testDb.db.orderLine.count()).toBe(2);
    },
  );

  it('sells no more of a sold out dish, but lets it be lowered or removed', async () => {
    const { path } = await openOrder();

    await testDb.db.branchItem.create({
      data: { branchId, itemId: dosa.itemId, isAvailable: false },
    });

    const more = await change(path, { quantity: 3 });

    expect(await errorCode(more)).toBe('dish.unavailable');
    expect(await changes()).toEqual([0, 0]);
    expect((await change(path, { quantity: 1 })).status).toBe(200);
    expect((await remove(path)).status).toBe(200);
  });

  it('sells no more of a removed size, and keeps the price it was sold at', async () => {
    const { path } = await openOrder();
    const variant = dosa.variantIds[0]!;

    await testDb.db.itemVariant.update({
      where: { id: variant },
      data: { pricePaise: 9900 },
    });

    const more = (await (await change(path, { quantity: 3 })).json()) as IOrder;

    expect(more.lines[0]!.unitPricePaise).toBe(8000);

    await testDb.db.itemVariant.update({
      where: { id: variant },
      data: { deletedAt: new Date() },
    });

    expect(await errorCode(await change(path, { quantity: 4 }))).toBe(
      'dish.unavailable',
    );
  });

  it('CL-02 the last quantity set wins', async () => {
    const { path } = await openOrder();
    const captain = await signIn(['bill.edit']);

    await change(path, { quantity: 3 }, captain);

    const order = (await (
      await change(path, { quantity: 4 })
    ).json()) as IOrder;

    expect(order.lines[0]!.quantity).toBe(4);
  });

  it.each(['the add-on is removed', 'the dish no longer offers it'])(
    'sells no more with an add-on once %s',
    async (how) => {
      const group = await testDb.db.addonGroup.create({
        data: {
          name: 'Extras',
          minPick: 0,
          maxPick: 1,
          addons: { create: [{ name: 'Extra butter', pricePaise: 1500 }] },
          items: { create: { itemId: dosa.itemId } },
        },
        include: { addons: true },
      });
      const bill = await openBill();
      const lineId = newId();
      const path = `/orders/${bill.id}/lines/${lineId}`;

      await added(bill.id, dosa.variantIds[0]!, {
        lineId,
        addons: [{ addonId: group.addons[0]!.id, quantity: 1 }],
      });
      expect((await change(path, { quantity: 2 })).status).toBe(200);

      if (how === 'the add-on is removed') {
        await testDb.db.addon.updateMany({ data: { deletedAt: new Date() } });
      } else {
        await testDb.db.itemAddonGroup.updateMany({
          data: { deletedAt: new Date() },
        });
      }

      expect(await errorCode(await change(path, { quantity: 3 }))).toBe(
        'dish.unavailable',
      );

      await remove(path);

      const log = await testDb.db.auditLog.findFirstOrThrow({
        where: { action: 'order.line.remove' },
      });

      expect(JSON.stringify(log)).toContain('Extra butter');
    },
  );

  it('checks the dish a combo line was sold with, not what its option is now', async () => {
    const combo = await createDish('Breakfast', [['Regular', 12000]]);

    await testDb.db.menuItem.update({
      where: { id: combo.itemId },
      data: { isCombo: true },
    });

    const group = await testDb.db.comboChoiceGroup.create({
      data: {
        comboItemId: combo.itemId,
        name: 'Drink',
        minPick: 1,
        maxPick: 1,
        options: { create: [{ variantId: coffee.variantIds[0]! }] },
      },
      include: { options: true },
    });
    const bill = await openBill();
    const lineId = newId();
    const option = group.options[0]!.id;

    await added(bill.id, combo.variantIds[0]!, { lineId, choices: [option] });
    // The owner points the same option at another dish, and the coffee runs out
    await testDb.db.comboChoiceOption.update({
      where: { id: option },
      data: { variantId: dosa.variantIds[0]! },
    });
    await testDb.db.branchItem.create({
      data: { branchId, itemId: coffee.itemId, isAvailable: false },
    });

    const more = await change(`/orders/${bill.id}/lines/${lineId}`, {
      quantity: 2,
    });

    expect(await errorCode(more)).toBe('dish.unavailable');
  });

  it.each([
    ['nothing to change', {}],
    ['a quantity of zero', { quantity: 0 }],
    ['a quantity over 999', { quantity: 1000 }],
    ['a price from the device', { quantity: 1, unitPricePaise: 1 }],
  ])('refuses %s with 400', async (_name, body) => {
    const { path } = await openOrder();

    expect((await change(path, body)).status).toBe(400);
    expect(await changes()).toEqual([0, 0]);
  });

  it("does not reach another bill's or branch's line, and needs bill.edit", async () => {
    const { lineId, path } = await openOrder();
    const other = await openBill();
    const elsewhere = await signIn(
      ['bill.edit'],
      await createBranch(testDb.db),
    );
    const viewer = await signIn(['bill.create']);
    const wrongBill = `/orders/${other.id}/lines/${lineId}`;

    expect((await change(wrongBill, { quantity: 5 })).status).toBe(404);
    expect((await remove(wrongBill)).status).toBe(404);
    expect((await change(path, { quantity: 5 }, elsewhere)).status).toBe(404);
    expect((await remove(path, elsewhere)).status).toBe(404);
    expect((await change(path, { quantity: 5 }, viewer)).status).toBe(403);
    expect((await remove(path, viewer)).status).toBe(403);
    expect(await changes()).toEqual([0, 0]);
  });

  it('tells a second device of every change, without customer details', async () => {
    const io = new Server(server.httpServer);
    const realtime = registerRealtime({
      io,
      db: testDb.db,
      authenticate: createSocketAuthenticator(testDb.db, testEnv.JWT_SECRET),
    });
    const device = await createDevice(testDb.db, branchId);
    const client = connect(server.baseUrl, {
      auth: await liveAuthFor(server.baseUrl, testDb.db, device),
      reconnection: false,
    });
    const events: { type: string }[] = [];

    setEventEmitter(realtime.emitToBranch);
    client.on(SOCKET_EVENTS.event, (event: { type: string }) =>
      events.push(event),
    );

    try {
      await new Promise<void>((resolve) => client.once('connect', resolve));

      const lineId = newId();
      const order = await post('/orders', {
        id: newId(),
        orderType: 'delivery',
        customerPhone: '9876543210',
        customerName: 'Meena',
        deliveryAddress: '12 Temple Street',
      });
      const path = `/orders/${((await order.json()) as IOrder).id}/lines`;

      await post(path, { lineId, variantId: dosa.variantIds[0]!, quantity: 1 });
      await change(`${path}/${lineId}`, { quantity: 2 });
      await remove(`${path}/${lineId}`);

      const area = await testDb.db.diningArea.create({
        data: { branchId, name: 'Hall' },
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

      await post('/orders', {
        id: newId(),
        orderType: 'table',
        tableId: table.id,
      });

      await vi.waitFor(() =>
        expect(events.map((event) => event.type)).toEqual([
          'bill.created',
          'bill.item_added',
          'bill.item_changed',
          'bill.item_changed',
          'bill.created',
          'table.seated',
          'table.status',
        ]),
      );
      expect(JSON.stringify(events)).not.toMatch(/9876543210|Meena|Temple/);
    } finally {
      client.disconnect();
      setEventEmitter(() => {});
      realtime.stop();
      await new Promise<void>((resolve) => io.close(() => resolve()));
    }
  });
});
