import {
  ALWAYS_SERVED,
  newId,
  type ICategory,
  type ICombo,
  type IComboRow,
  type IMenuCatalogue,
  type IMenuItemDetail,
  type IMenuItemRow,
  type ISignInResponse,
  type TFoodType,
} from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { assertDishAvailable } from '../../src/modules/menu/availability.service';
import { createBranch, createStaff } from '../helpers/seed';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;
let branchA: string;
let ownerToken: string;
let viewerToken: string;
let categoryId: string;
let taxRateId: string;
let stationId: string;
let beverageStationId: string;

async function call(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

const asOwner = (method: string, path: string, body?: unknown) =>
  call(method, path, { token: ownerToken, body });

async function json<T>(response: Response): Promise<T> {
  expect(response.status, await response.clone().text()).toBeLessThan(300);

  return (await response.json()) as T;
}

async function errorOf(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);

  return (await readErrorBody(response)).error;
}

async function signIn(username: string, password: string): Promise<string> {
  const session = await json<ISignInResponse>(
    await call('POST', '/auth/password', { body: { username, password } }),
  );

  return session.token;
}

let codeNumber = 0;

function dishBody(
  price: number,
  over: { foodType?: TFoodType; stationId?: string; sizes?: string[] } = {},
) {
  codeNumber += 1;

  return {
    id: newId(),
    categoryId,
    code: `D${codeNumber}`,
    name: `Dish ${codeNumber}`,
    description: null,
    foodType: over.foodType ?? 'veg',
    taxRateId,
    stationId: over.stationId ?? stationId,
    serving: ALWAYS_SERVED,
    variants: (over.sizes ?? ['Regular']).map((name, index) => ({
      id: newId(),
      name,
      pricePaise: price * (index + 1),
      isDefault: index === 0,
    })),
    translations: [] as unknown[],
  };
}

async function addDish(
  price: number,
  over: Parameters<typeof dishBody>[1] = {},
): Promise<IMenuItemDetail> {
  return json<IMenuItemDetail>(
    await asOwner('POST', '/menu-items', dishBody(price, over)),
  );
}

const variantOf = (dish: IMenuItemDetail) => dish.variants[0]!.id;

const option = (dish: IMenuItemDetail, extraPricePaise = 0) => ({
  id: newId(),
  variantId: variantOf(dish),
  extraPricePaise,
});

/** South Indian Breakfast: 2 idli and a vada, plus one drink. */
async function breakfast(over: Record<string, unknown> = {}) {
  const idli = await addDish(4000);
  const vada = await addDish(5000);
  const coffee = await addDish(3000, { stationId: beverageStationId });
  const lassi = await addDish(7000, { stationId: beverageStationId });

  codeNumber += 1;

  const body = {
    id: newId(),
    name: `Breakfast ${codeNumber}`,
    code: `C${codeNumber}`,
    categoryId,
    pricePaise: 12000,
    taxRateId,
    isOnSale: true,
    serving: ALWAYS_SERVED,
    fixedParts: [
      { variantId: variantOf(idli), quantity: 2 },
      { variantId: variantOf(vada), quantity: 1 },
    ],
    choiceGroups: [
      {
        id: newId(),
        name: 'Choose a drink',
        minPick: 1,
        maxPick: 1,
        options: [option(coffee), option(lassi, 3000)],
      },
    ],
    translations: [] as unknown[],
    ...over,
  };

  return { idli, vada, coffee, lassi, body };
}

async function addBreakfast(over: Record<string, unknown> = {}) {
  const made = await breakfast(over);
  const combo = await json<ICombo>(await asOwner('POST', '/combos', made.body));

  return { ...made, combo };
}

const catalogue = async (lang = 'en') =>
  json<IMenuCatalogue>(
    await asOwner('GET', `/menu/catalogue?orderType=table&lang=${lang}`),
  );

const switchOff = async (itemId: string) =>
  json(
    await asOwner('PUT', `/menu-items/${itemId}/availability`, {
      isAvailable: false,
    }),
  );

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchA = await createBranch(testDb.db);
  taxRateId = (
    await testDb.db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
  ).id;
  stationId = (
    await testDb.db.station.create({
      data: { branchId: branchA, name: 'Kitchen' },
    })
  ).id;
  beverageStationId = (
    await testDb.db.station.create({
      data: { branchId: branchA, name: 'Beverages' },
    })
  ).id;
  await createStaff(testDb.db, {
    branchId: branchA,
    permissions: [
      'menu.view',
      'menu.manage',
      'branch.all',
      'dish.availability',
    ],
    account: { username: 'boss', password: 'boss-password-1' },
  });
  await createStaff(testDb.db, {
    branchId: branchA,
    permissions: ['menu.view'],
    account: { username: 'viewer', password: 'viewer-password-1' },
  });
  ownerToken = await signIn('boss', 'boss-password-1');
  viewerToken = await signIn('viewer', 'viewer-password-1');
  categoryId = (
    await json<ICategory>(
      await asOwner('POST', '/categories', {
        id: newId(),
        parentId: null,
        name: 'Combos',
        colour: null,
        translations: [],
      }),
    )
  ).id;
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('who may work with combos', () => {
  it('needs a sign-in, and menu.manage to read and to change', async () => {
    const { combo, body } = await addBreakfast();
    const asViewer = (method: string, path: string, sent?: unknown) =>
      call(method, path, { token: viewerToken, body: sent });

    expect((await call('GET', '/combos')).status).toBe(401);
    // The editor's reads hold every branch's prices: menu.manage only (security review, 29 Dec 2026)
    expect((await asViewer('GET', '/combos')).status).toBe(403);
    expect((await asViewer('GET', `/combos/${combo.id}`)).status).toBe(403);
    expect((await asViewer('POST', '/combos', body)).status).toBe(403);
    expect((await asViewer('PUT', `/combos/${combo.id}`, body)).status).toBe(
      403,
    );
    expect(
      (await asViewer('POST', `/combos/${combo.id}/copy`, { newId: newId() }))
        .status,
    ).toBe(403);
    expect((await asViewer('DELETE', `/combos/${combo.id}`)).status).toBe(403);
  });
});

describe('saving a combo', () => {
  it('saves parts, groups and options, with one audit row and one event', async () => {
    const before = await testDb.db.event.count({
      where: { type: 'menu.changed' },
    });
    const made = await breakfast();

    // Each dish announced itself
    const afterDishes = await testDb.db.event.count({
      where: { type: 'menu.changed' },
    });
    const combo = await json<ICombo>(
      await asOwner('POST', '/combos', made.body),
    );

    expect(afterDishes - before).toBe(4);
    expect(
      (await testDb.db.event.count({ where: { type: 'menu.changed' } })) -
        afterDishes,
    ).toBe(1);
    expect(
      await testDb.db.auditLog.count({
        where: { entityId: combo.id, action: 'combo.save' },
      }),
    ).toBe(1);
    expect(combo).toMatchObject({
      code: made.body.code,
      pricePaise: 12000,
      isOnSale: true,
      serving: ALWAYS_SERVED,
      foodType: 'veg',
      hiddenInBranchIds: [],
    });
    expect(
      combo.fixedParts.map((part) => [part.itemName, part.quantity]),
    ).toEqual([
      [made.idli.name, 2],
      [made.vada.name, 1],
    ]);
    expect(
      combo.choiceGroups[0]!.options.map((o) => [
        o.itemName,
        o.variantName,
        o.extraPricePaise,
      ]),
    ).toEqual([
      [made.coffee.name, null, 0],
      [made.lassi.name, null, 3000],
    ]);
  });

  it('works out the separate price and the saving', async () => {
    const { combo } = await addBreakfast();

    // 2 x 40 + 50 + the first drink 30 = 160, sold at 120
    expect(combo).toMatchObject({
      separatePricePaise: 16000,
      savingPaise: 4000,
    });

    const row = (await json<IComboRow[]>(await asOwner('GET', '/combos'))).find(
      (candidate) => candidate.id === combo.id,
    );

    expect(row).toMatchObject({
      separatePricePaise: 16000,
      savingPaise: 4000,
      fixedPartCount: 2,
      choiceGroupCount: 1,
    });
  });

  it('changes the lists on update and keeps the same size id', async () => {
    const { combo, body, idli } = await addBreakfast();
    const updated = await json<ICombo>(
      await asOwner('PUT', `/combos/${combo.id}`, {
        ...body,
        pricePaise: 10000,
        fixedParts: [{ variantId: variantOf(idli), quantity: 3 }],
        choiceGroups: [],
      }),
    );

    expect(updated.variantId).toBe(combo.variantId);
    expect(updated).toMatchObject({ pricePaise: 10000, choiceGroups: [] });
    expect(updated.fixedParts).toHaveLength(1);
    expect(updated.fixedParts[0]!.quantity).toBe(3);

    // What was taken out is kept as removed, and can be put back
    const restored = await json<ICombo>(
      await asOwner('PUT', `/combos/${combo.id}`, body),
    );

    expect(restored.fixedParts).toHaveLength(2);
    expect(restored.choiceGroups[0]!.options).toHaveLength(2);
    expect(
      await testDb.db.comboComponent.count({
        where: { comboItemId: combo.id },
      }),
    ).toBe(2);
  });

  it('refuses a group asking for more than it offers, and a combo inside a combo', async () => {
    const { combo, body, coffee } = await addBreakfast();
    const tooMany = await asOwner('PUT', `/combos/${combo.id}`, {
      ...body,
      choiceGroups: [
        {
          id: newId(),
          name: 'Drinks',
          minPick: 2,
          maxPick: 2,
          options: [option(coffee)],
        },
      ],
    });
    const nested = await asOwner('PUT', `/combos/${combo.id}`, {
      ...body,
      fixedParts: [{ variantId: combo.variantId, quantity: 1 }],
    });

    expect((await errorOf(tooMany, 400)).code).toBe('validation.failed');
    expect((await errorOf(nested, 400)).code).toBe('menu.combo_in_combo');
  });

  it('refuses a missing dish, a used code, and ids of another combo, and saves nothing', async () => {
    const first = await addBreakfast();
    const second = await addBreakfast();
    const path = `/combos/${second.combo.id}`;
    const missing = await asOwner('PUT', path, {
      ...second.body,
      fixedParts: [{ variantId: newId(), quantity: 1 }],
    });
    const taken = await asOwner('PUT', path, {
      ...second.body,
      code: first.body.code,
    });
    const stolen = await asOwner('PUT', path, {
      ...second.body,
      pricePaise: 1,
      choiceGroups: first.body.choiceGroups,
    });
    const again = await asOwner('POST', '/combos', second.body);

    expect((await errorOf(missing, 400)).code).toBe('menu.unknown_reference');
    expect((await errorOf(taken, 409)).code).toBe('menu.code_taken');
    expect((await errorOf(stolen, 409)).code).toBe('request.conflict');
    expect((await errorOf(again, 409)).code).toBe('request.conflict');
    expect((await json<ICombo>(await asOwner('GET', path))).pricePaise).toBe(
      12000,
    );
    expect(
      (await json<ICombo>(await asOwner('GET', `/combos/${first.combo.id}`)))
        .choiceGroups[0]!.options,
    ).toHaveLength(2);
  });

  it('marks the combo with the strictest food type of its dishes, also after a dish changes', async () => {
    const { combo, lassi } = await addBreakfast();
    const body = {
      ...dishBody(7000, { stationId: beverageStationId }),
      id: lassi.id,
      code: lassi.code,
      name: lassi.name,
      foodType: 'egg',
      variants: lassi.variants,
    };

    await json(await asOwner('PUT', `/menu-items/${lassi.id}`, body));

    expect(
      (await json<ICombo>(await asOwner('GET', `/combos/${combo.id}`)))
        .foodType,
    ).toBe('egg');

    const event = await testDb.db.event.findFirst({
      where: { type: 'menu.changed' },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(event!.payload).ids).toEqual([lassi.id, combo.id]);
  });
});

describe('dishes and combos', () => {
  it('announces the combos of a dish when the dish changes at all, such as its price', async () => {
    const { combo, idli } = await addBreakfast();

    await json(
      await asOwner('PUT', `/menu-items/${idli.id}`, {
        ...dishBody(1),
        id: idli.id,
        code: idli.code,
        name: idli.name,
        variants: [{ ...idli.variants[0]!, pricePaise: 4500 }],
      }),
    );

    const event = await testDb.db.event.findFirst({
      where: { type: 'menu.changed' },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(event!.payload).ids).toEqual([idli.id, combo.id]);
  });

  it('keeps a combo out of the dish list and refuses dish saves on it', async () => {
    const { combo } = await addBreakfast();
    const rows = await json<IMenuItemRow[]>(
      await asOwner('GET', '/menu-items'),
    );
    const save = await asOwner('PUT', `/menu-items/${combo.id}`, {
      ...dishBody(100),
      code: combo.code,
    });
    const remove = await asOwner('DELETE', `/menu-items/${combo.id}`);

    expect(rows.map((row) => row.id)).not.toContain(combo.id);
    expect((await errorOf(save, 409)).code).toBe('menu.is_combo');
    expect((await errorOf(remove, 409)).code).toBe('menu.is_combo');
  });

  it('refuses add-on groups on a combo, which has its own choice groups', async () => {
    const { combo } = await addBreakfast();
    const groups = await asOwner('PUT', `/menu-items/${combo.id}/pricing`, {
      addonGroupIds: [newId()],
      overrides: [],
      hiddenInBranchIds: [],
    });

    expect((await errorOf(groups, 409)).code).toBe('menu.is_combo');
  });

  it('answers 404 for a dish asked for as a combo', async () => {
    const dish = await addDish(1000);

    expect((await asOwner('GET', `/combos/${dish.id}`)).status).toBe(404);
    expect((await asOwner('DELETE', `/combos/${dish.id}`)).status).toBe(404);
  });

  it('refuses removing a dish or a size a combo uses, and allows it once the combo is gone', async () => {
    const thali = await addDish(10000, { sizes: ['Half', 'Full'] });
    const half = thali.variants[0]!;
    const full = thali.variants[1]!;
    const { combo } = await addBreakfast({
      fixedParts: [{ variantId: full.id, quantity: 1 }],
    });
    const removeDish = await asOwner('DELETE', `/menu-items/${thali.id}`);
    const dropSize = await asOwner('PUT', `/menu-items/${thali.id}`, {
      ...dishBody(1),
      id: thali.id,
      code: thali.code,
      variants: [half],
    });
    const error = await errorOf(removeDish, 409);

    expect(error).toMatchObject({
      code: 'menu.used_in_combo',
      details: { combos: combo.name },
    });
    expect((await errorOf(dropSize, 409)).code).toBe('menu.used_in_combo');
    expect(combo.fixedParts[0]!.variantName).toBe('Full');
    expect((await asOwner('DELETE', `/combos/${combo.id}`)).status).toBe(204);
    expect((await asOwner('GET', `/combos/${combo.id}`)).status).toBe(404);
    expect((await asOwner('DELETE', `/menu-items/${thali.id}`)).status).toBe(
      204,
    );
  });

  it('also guards a dish that is only an option', async () => {
    const { coffee } = await addBreakfast();
    const remove = await asOwner('DELETE', `/menu-items/${coffee.id}`);

    expect((await errorOf(remove, 409)).code).toBe('menu.used_in_combo');
  });
});

describe('copying a combo', () => {
  it('makes a new combo with new ids, a new code, off sale', async () => {
    const { combo } = await addBreakfast();
    const copy = await json<ICombo>(
      await asOwner('POST', `/combos/${combo.id}/copy`, { newId: newId() }),
    );
    const second = await json<ICombo>(
      await asOwner('POST', `/combos/${combo.id}/copy`, { newId: newId() }),
    );
    const ids = (c: ICombo) => [
      c.id,
      c.variantId,
      ...c.choiceGroups.flatMap((g) => [g.id, ...g.options.map((o) => o.id)]),
    ];

    expect(copy).toMatchObject({
      name: `${combo.name} copy`,
      pricePaise: combo.pricePaise,
      isOnSale: false,
    });
    expect(copy.code).not.toBe(combo.code);
    expect(second.code).not.toBe(copy.code);
    expect(copy.code.length).toBeLessThanOrEqual(8);
    expect(ids(copy).filter((id) => ids(combo).includes(id))).toEqual([]);
    expect(copy.fixedParts).toEqual(combo.fixedParts);
  });

  it('shortens an 8 letter code and an 80 letter name to fit', async () => {
    const { combo } = await addBreakfast({
      code: 'LONGCODE',
      name: 'N'.repeat(80),
    });
    const copy = await json<ICombo>(
      await asOwner('POST', `/combos/${combo.id}/copy`, { newId: newId() }),
    );

    expect(copy.code).toBe('LONGCOD2');
    expect(copy.name).toBe(`${'N'.repeat(75)} copy`);
  });
});

describe('the catalogue', () => {
  it('lists a combo on sale with what is in it, in the asked language', async () => {
    const { combo, idli, body } = await addBreakfast();

    await json(
      await asOwner('PUT', `/menu-items/${idli.id}`, {
        ...dishBody(4000),
        id: idli.id,
        code: idli.code,
        name: idli.name,
        variants: idli.variants,
        translations: [{ language: 'kn', field: 'name', value: 'ಇಡ್ಲಿ' }],
      }),
    );

    const menu = await catalogue('kn');
    const entry = menu.combos.find((c) => c.itemId === combo.id)!;

    expect(menu.items.find((i) => i.id === combo.id)?.isCombo).toBe(true);
    expect(entry.isAvailable).toBe(true);
    expect(entry.fixedParts[0]).toMatchObject({
      itemName: 'ಇಡ್ಲಿ',
      quantity: 2,
      isAvailable: true,
    });
    expect(entry.fixedParts[0]).not.toHaveProperty('pricePaise');
    expect(entry.choiceGroups[0]!.options[1]!.extraPricePaise).toBe(3000);

    await json(
      await asOwner('PUT', `/combos/${combo.id}`, {
        ...body,
        isOnSale: false,
      }),
    );

    const after = await catalogue();

    expect(after.items.map((i) => i.id)).not.toContain(combo.id);
    expect(after.combos.map((c) => c.itemId)).not.toContain(combo.id);
  });

  it('greys a combo out for a sold-out part, and only the option for a sold-out option', async () => {
    const { combo, idli, coffee } = await addBreakfast();

    await switchOff(coffee.id);

    let entry = (await catalogue()).combos.find((c) => c.itemId === combo.id)!;

    expect(entry.isAvailable).toBe(true);
    expect(entry.choiceGroups[0]!.options[0]!.isAvailable).toBe(false);
    await switchOff(idli.id);
    entry = (await catalogue()).combos.find((c) => c.itemId === combo.id)!;
    expect(entry.isAvailable).toBe(false);
  });

  it('keeps a combo whose dish is hidden in the branch, and leaves out a hidden combo', async () => {
    const { combo, vada } = await addBreakfast();
    const hide = async (itemId: string) =>
      json(
        await asOwner('PUT', `/menu-items/${itemId}/pricing`, {
          addonGroupIds: [],
          overrides: [],
          hiddenInBranchIds: [branchA],
        }),
      );

    await hide(vada.id);

    let menu = await catalogue();

    expect(menu.items.map((i) => i.id)).not.toContain(vada.id);
    expect(
      menu.combos.find((c) => c.itemId === combo.id)?.fixedParts[1]?.itemName,
    ).toBe(vada.name);
    await hide(combo.id);
    menu = await catalogue();
    expect(menu.combos.map((c) => c.itemId)).not.toContain(combo.id);
  });
});

describe('adding a combo to a bill', () => {
  it('is refused for a removed combo and for one hidden in the branch', async () => {
    const removed = (await addBreakfast()).combo;
    const hidden = (await addBreakfast()).combo;

    await assertDishAvailable(testDb.db, branchA, removed.id);
    await asOwner('DELETE', `/combos/${removed.id}`);
    await asOwner('PUT', `/menu-items/${hidden.id}/pricing`, {
      addonGroupIds: [],
      overrides: [],
      hiddenInBranchIds: [branchA],
    });

    for (const id of [removed.id, hidden.id, newId()]) {
      await expect(
        assertDishAvailable(testDb.db, branchA, id),
      ).rejects.toMatchObject({ code: 'dish.unavailable' });
    }
  });

  it('is refused when a part or a picked option is sold out, or it is off sale', async () => {
    const { combo, idli, coffee, body } = await addBreakfast();
    const [coffeeOption, lassiOption] = combo.choiceGroups[0]!.options;
    const check = (picked: string[]) =>
      assertDishAvailable(testDb.db, branchA, combo.id, new Date(), picked);

    await switchOff(coffee.id);
    await check([lassiOption!.id]);
    await expect(check([coffeeOption!.id])).rejects.toMatchObject({
      statusCode: 409,
      code: 'dish.unavailable',
      details: { itemId: coffee.id },
    });
    await switchOff(idli.id);
    await expect(check([lassiOption!.id])).rejects.toMatchObject({
      details: { itemId: idli.id },
    });
    await json(
      await asOwner('PUT', `/menu-items/${idli.id}/availability`, {
        isAvailable: true,
      }),
    );
    await json(
      await asOwner('PUT', `/combos/${combo.id}`, {
        ...body,
        isOnSale: false,
      }),
    );
    await expect(check([lassiOption!.id])).rejects.toMatchObject({
      code: 'dish.unavailable',
    });
  });
});
