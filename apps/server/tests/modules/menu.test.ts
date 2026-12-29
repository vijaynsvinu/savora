import {
  ALWAYS_SERVED,
  newId,
  type ICategory,
  type IMenuCatalogue,
  type IMenuItemDetail,
  type IMenuItemRow,
  type ISignInResponse,
  type ITaxRate,
} from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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
let branchId: string;
let ownerToken: string;
let viewerToken: string;
let cashierToken: string;
let taxRateId: string;
let stationId: string;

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

async function json<T>(response: Response): Promise<T> {
  expect(response.status, await response.clone().text()).toBeLessThan(300);

  return (await response.json()) as T;
}

async function signIn(username: string, password: string): Promise<string> {
  const session = await json<ISignInResponse>(
    await call('POST', '/auth/password', { body: { username, password } }),
  );

  return session.token;
}

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  taxRateId = (
    await testDb.db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
  ).id;
  stationId = (
    await testDb.db.station.create({
      data: { branchId, name: 'Main kitchen' },
    })
  ).id;

  await createStaff(testDb.db, {
    branchId,
    permissions: ['menu.view', 'menu.manage', 'settings.manage'],
    account: { username: 'boss', password: 'boss-password-1' },
  });
  await createStaff(testDb.db, {
    branchId,
    permissions: ['menu.view'],
    account: { username: 'viewer', password: 'viewer-password-1' },
  });
  await createStaff(testDb.db, {
    branchId,
    permissions: ['bill.create'],
    account: { username: 'till', password: 'till-password-1' },
  });
  ownerToken = await signIn('boss', 'boss-password-1');
  viewerToken = await signIn('viewer', 'viewer-password-1');
  cashierToken = await signIn('till', 'till-password-1');
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

function categoryBody(name: string, parentId: string | null = null) {
  return {
    id: newId(),
    parentId,
    name,
    colour: null,
    translations: [] as { language: string; value: string }[],
  };
}

async function addCategory(name: string, parentId: string | null = null) {
  return json<ICategory>(
    await call('POST', '/categories', {
      token: ownerToken,
      body: categoryBody(name, parentId),
    }),
  );
}

function itemBody(
  categoryId: string,
  code: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    id: newId(),
    categoryId,
    code,
    name: `Dish ${code}`,
    description: null,
    foodType: 'veg',
    taxRateId,
    stationId,
    serving: ALWAYS_SERVED,
    variants: [
      { id: newId(), name: 'Regular', pricePaise: 6000, isDefault: true },
    ],
    translations: [] as { language: string; field: string; value: string }[],
    ...overrides,
  };
}

async function addItem(
  categoryId: string,
  code: string,
  overrides: Record<string, unknown> = {},
) {
  return json<IMenuItemDetail>(
    await call('POST', '/menu-items', {
      token: ownerToken,
      body: itemBody(categoryId, code, overrides),
    }),
  );
}

async function errorCodeOf(response: Response): Promise<string> {
  return (await readErrorBody(response)).error.code;
}

describe('who may use the menu', () => {
  it('needs a sign-in, menu.view to read the catalogue and menu.manage for the editor and changes', async () => {
    const category = await addCategory('Access check');
    const item = await json<IMenuItemDetail>(
      await call('POST', '/menu-items', {
        token: ownerToken,
        body: itemBody(category.id, 'ACC1'),
      }),
    );

    expect((await call('GET', '/categories')).status).toBe(401);
    expect(
      (await call('GET', '/menu/catalogue', { token: cashierToken })).status,
    ).toBe(403);
    expect(
      (await call('GET', '/menu/catalogue', { token: viewerToken })).status,
    ).toBe(200);
    expect(
      (await call('GET', '/menu/availability', { token: viewerToken })).status,
    ).toBe(200);

    // The editor's reads hold every branch's prices and hidden lists: menu.manage only (security
    // review, 29 Dec 2026)
    for (const path of [
      '/categories',
      '/menu-items',
      `/menu-items/${item.id}`,
    ]) {
      expect(
        (await call('GET', path, { token: viewerToken })).status,
        path,
      ).toBe(403);
      expect(
        (await call('GET', path, { token: ownerToken })).status,
        path,
      ).toBe(200);
    }

    const forbidden = await call('POST', '/categories', {
      token: viewerToken,
      body: categoryBody('Nope'),
    });

    expect(forbidden.status).toBe(403);
    expect(await errorCodeOf(forbidden)).toBe('auth.forbidden');
    expect(
      (
        await call('DELETE', `/categories/${category.id}`, {
          token: viewerToken,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call('POST', '/menu-items', {
          token: viewerToken,
          body: itemBody(category.id, 'NO1'),
        })
      ).status,
    ).toBe(403);
  });
});

describe('categories', () => {
  it('adds categories at the end of their siblings, and nests them', async () => {
    const meals = await addCategory('Meals');
    const tiffin = await addCategory('Tiffin');
    const thali = await addCategory('Thali', meals.id);

    expect(tiffin.sortOrder).toBe(meals.sortOrder + 1);
    expect(thali).toMatchObject({ parentId: meals.id, sortOrder: 0 });

    const list = await json<ICategory[]>(
      await call('GET', '/categories', { token: ownerToken }),
    );

    expect(list.map((c) => c.id)).toEqual(
      expect.arrayContaining([meals.id, tiffin.id, thali.id]),
    );
  });

  it('renames, recolours and translates a category, and writes an audit row and an event', async () => {
    const category = await addCategory('Sweets');
    const saved = await json<ICategory>(
      await call('PUT', `/categories/${category.id}`, {
        token: ownerToken,
        body: {
          ...categoryBody('Desserts'),
          colour: '#1F7A4D',
          translations: [{ language: 'kn', value: 'ಸಿಹಿ' }],
        },
      }),
    );

    expect(saved).toMatchObject({
      id: category.id,
      name: 'Desserts',
      colour: '#1F7A4D',
      translations: [{ language: 'kn', value: 'ಸಿಹಿ' }],
    });

    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { entityId: category.id, action: 'category.save' },
      orderBy: { createdAt: 'desc' },
    });
    const event = await testDb.db.event.findFirstOrThrow({
      where: { branchId, type: 'menu.changed', entityId: category.id },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(audit.before ?? '{}')).toMatchObject({ name: 'Sweets' });
    expect(JSON.parse(audit.after ?? '{}')).toMatchObject({ name: 'Desserts' });
    expect(JSON.parse(event.payload)).toEqual({
      kind: 'category',
      ids: [category.id],
    });
  });

  it('removes a translation that is not in the next save', async () => {
    const category = await addCategory('Juices');

    await json(
      await call('PUT', `/categories/${category.id}`, {
        token: ownerToken,
        body: {
          ...categoryBody('Juices'),
          translations: [
            { language: 'kn', value: 'ಜ್ಯೂಸ್' },
            { language: 'hi', value: 'जूस' },
          ],
        },
      }),
    );

    const saved = await json<ICategory>(
      await call('PUT', `/categories/${category.id}`, {
        token: ownerToken,
        body: {
          ...categoryBody('Juices'),
          translations: [{ language: 'hi', value: 'जूस' }],
        },
      }),
    );

    expect(saved.translations).toEqual([{ language: 'hi', value: 'जूस' }]);
  });

  it('moves a category under another and puts it last there', async () => {
    const top = await addCategory('Moves top');
    const other = await addCategory('Moves other');
    const first = await addCategory('First child', other.id);
    const moving = await addCategory('Mover');
    const moved = await json<ICategory>(
      await call('PUT', `/categories/${moving.id}`, {
        token: ownerToken,
        body: categoryBody('Mover', other.id),
      }),
    );

    expect(moved.parentId).toBe(other.id);
    expect(moved.sortOrder).toBe(first.sortOrder + 1);
    expect(top.parentId).toBeNull();
  });

  it('refuses a category inside itself or below it, and one nested too deep', async () => {
    const a = await addCategory('Cycle A');
    const b = await addCategory('Cycle B', a.id);
    const c = await addCategory('Cycle C', b.id);

    for (const parentId of [a.id, b.id, c.id]) {
      const response = await call('PUT', `/categories/${a.id}`, {
        token: ownerToken,
        body: categoryBody('Cycle A', parentId),
      });

      expect(response.status).toBe(400);
      expect(await errorCodeOf(response)).toBe('menu.category_cycle');
    }

    const tooDeep = await call('POST', '/categories', {
      token: ownerToken,
      body: categoryBody('Cycle D', c.id),
    });

    expect(tooDeep.status).toBe(400);
    expect(await errorCodeOf(tooDeep)).toBe('menu.category_cycle');
  });

  it('refuses a parent that does not exist, and an id that is already used', async () => {
    const missing = await call('POST', '/categories', {
      token: ownerToken,
      body: categoryBody('Orphan', newId()),
    });
    const existing = await addCategory('Twice');
    const again = await call('POST', '/categories', {
      token: ownerToken,
      body: { ...categoryBody('Twice'), id: existing.id },
    });

    expect(missing.status).toBe(400);
    expect(await errorCodeOf(missing)).toBe('menu.unknown_reference');
    expect(again.status).toBe(409);
  });

  it('reorders the categories under one parent, and only with all of them', async () => {
    const parent = await addCategory('Order parent');
    const one = await addCategory('One', parent.id);
    const two = await addCategory('Two', parent.id);
    const three = await addCategory('Three', parent.id);
    const reordered = await json<ICategory[]>(
      await call('PUT', '/category-order', {
        token: ownerToken,
        body: { parentId: parent.id, ids: [three.id, one.id, two.id] },
      }),
    );
    const children = reordered.filter((c) => c.parentId === parent.id);

    expect(children.map((c) => c.name)).toEqual(['Three', 'One', 'Two']);

    const partial = await call('PUT', '/category-order', {
      token: ownerToken,
      body: { parentId: parent.id, ids: [one.id, two.id] },
    });

    expect(partial.status).toBe(409);
  });

  it('removes an empty category, and refuses one with dishes or sub-categories', async () => {
    const empty = await addCategory('Empty');
    const full = await addCategory('Full');
    const withChild = await addCategory('With child');

    await addCategory('Child', withChild.id);
    await addItem(full.id, 'FUL');

    const removed = await call('DELETE', `/categories/${empty.id}`, {
      token: ownerToken,
    });
    const refusedItems = await call('DELETE', `/categories/${full.id}`, {
      token: ownerToken,
    });
    const refusedChild = await call('DELETE', `/categories/${withChild.id}`, {
      token: ownerToken,
    });
    const list = await json<ICategory[]>(
      await call('GET', '/categories', { token: ownerToken }),
    );

    expect(removed.status).toBe(204);
    expect(refusedItems.status).toBe(409);
    expect(await errorCodeOf(refusedItems)).toBe('menu.category_not_empty');
    expect(refusedChild.status).toBe(409);
    expect(list.some((c) => c.id === empty.id)).toBe(false);
    expect(
      (await call('DELETE', `/categories/${empty.id}`, { token: ownerToken }))
        .status,
    ).toBe(404);
  });
});

describe('saving a dish', () => {
  it('saves the dish with its sizes and translations in one go, and shows it again', async () => {
    const category = await addCategory('Dosa');
    const body = itemBody(category.id, 'msd', {
      name: 'Masala dosa',
      description: 'Crisp, with potato palya',
      foodType: 'veg',
      variants: [
        { id: newId(), name: 'Regular', pricePaise: 9000, isDefault: true },
        { id: newId(), name: 'Large', pricePaise: 12000, isDefault: false },
      ],
      translations: [
        { language: 'kn', field: 'name', value: 'ಮಸಾಲೆ ದೋಸೆ' },
        { language: 'hi', field: 'description', value: 'आलू के साथ' },
      ],
    });
    const created = await call('POST', '/menu-items', {
      token: ownerToken,
      body,
    });
    const detail = (await created.json()) as IMenuItemDetail;

    expect(created.status).toBe(201);
    // A short code typed in lower case is kept in capitals
    expect(detail).toMatchObject({
      id: body.id,
      code: 'MSD',
      name: 'Masala dosa',
      description: 'Crisp, with potato palya',
      photoUrl: null,
      isCombo: false,
      taxRateId,
      stationId,
      serving: ALWAYS_SERVED,
    });
    expect(detail.variants.map((v) => [v.name, v.pricePaise])).toEqual([
      ['Regular', 9000],
      ['Large', 12000],
    ]);
    expect(detail.translations).toHaveLength(2);

    const again = await json<IMenuItemDetail>(
      await call('GET', `/menu-items/${body.id}`, { token: ownerToken }),
    );

    expect(again).toEqual(detail);
  });

  it('refuses a dish without a size, with two sizes shown first, or with repeated size names', async () => {
    const category = await addCategory('Bad bodies');
    const regular = { id: newId(), name: 'Regular', pricePaise: 100 };
    const bad = [
      { variants: [] },
      {
        variants: [
          { ...regular, isDefault: true },
          { id: newId(), name: 'Large', pricePaise: 200, isDefault: true },
        ],
      },
      { variants: [{ ...regular, isDefault: false }] },
      {
        variants: [
          { ...regular, isDefault: true },
          { id: newId(), name: ' regular ', pricePaise: 200, isDefault: false },
        ],
      },
      {
        variants: [{ ...regular, pricePaise: -1, isDefault: true }],
      },
    ];

    for (const overrides of bad) {
      const response = await call('POST', '/menu-items', {
        token: ownerToken,
        body: itemBody(category.id, 'BAD', overrides),
      });

      expect(response.status, JSON.stringify(overrides)).toBe(400);
      expect(await errorCodeOf(response)).toBe('validation.failed');
    }
  });

  it('refuses a short code that another dish has, in any letter case', async () => {
    const category = await addCategory('Codes');

    await addItem(category.id, 'IDL');

    for (const code of ['IDL', 'idl']) {
      const response = await call('POST', '/menu-items', {
        token: ownerToken,
        body: itemBody(category.id, code),
      });

      expect(response.status).toBe(409);
      expect(await errorCodeOf(response)).toBe('menu.code_taken');
    }
  });

  it('gives a removed dish its code back, and lets a dish keep its own code when saved again', async () => {
    const category = await addCategory('Code reuse');
    const first = await addItem(category.id, 'RUS');

    await call('DELETE', `/menu-items/${first.id}`, { token: ownerToken });

    const second = await addItem(category.id, 'RUS');
    const resaved = await call('PUT', `/menu-items/${second.id}`, {
      token: ownerToken,
      body: {
        ...itemBody(category.id, 'RUS'),
        id: second.id,
        variants: second.variants,
      },
    });

    expect(second.code).toBe('RUS');
    expect(resaved.status).toBe(200);
  });

  it('refuses a missing category, GST rate or kitchen station, and a station of another branch', async () => {
    const category = await addCategory('References');
    const otherBranchId = await createBranch(testDb.db);
    const otherStation = await testDb.db.station.create({
      data: { branchId: otherBranchId, name: 'Elsewhere' },
    });
    const cases: [Record<string, unknown>, string][] = [
      [{ categoryId: newId() }, 'categoryId'],
      [{ taxRateId: newId() }, 'taxRateId'],
      [{ stationId: newId() }, 'stationId'],
      [{ stationId: otherStation.id }, 'stationId'],
    ];

    for (const [overrides, field] of cases) {
      const response = await call('POST', '/menu-items', {
        token: ownerToken,
        body: itemBody(category.id, 'REF', overrides),
      });
      const body = await readErrorBody(response);

      expect(response.status).toBe(400);
      expect(body.error).toMatchObject({
        code: 'menu.unknown_reference',
        details: { field },
      });
    }
  });

  it('refuses a language that is not one of the menu languages', async () => {
    const category = await addCategory('Languages');
    const response = await call('POST', '/menu-items', {
      token: ownerToken,
      body: itemBody(category.id, 'LNG', {
        translations: [{ language: 'xx', field: 'name', value: 'Nope' }],
      }),
    });

    expect(response.status).toBe(400);
  });

  it('replaces the sizes and translations on a change, keeping the sizes that stay', async () => {
    const category = await addCategory('Replace');
    const created = await addItem(category.id, 'REP', {
      variants: [
        { id: newId(), name: 'Regular', pricePaise: 5000, isDefault: true },
        { id: newId(), name: 'Large', pricePaise: 8000, isDefault: false },
      ],
      translations: [{ language: 'kn', field: 'name', value: 'ಹಳೆಯದು' }],
    });
    const [keep, drop] = created.variants as [
      IMenuItemDetail['variants'][number],
      IMenuItemDetail['variants'][number],
    ];
    const saved = await json<IMenuItemDetail>(
      await call('PUT', `/menu-items/${created.id}`, {
        token: ownerToken,
        body: {
          ...itemBody(category.id, 'REP'),
          id: created.id,
          name: 'Renamed',
          variants: [
            { ...keep, pricePaise: 5500 },
            { id: newId(), name: 'Jumbo', pricePaise: 9000, isDefault: false },
          ],
          translations: [{ language: 'hi', field: 'name', value: 'नया' }],
        },
      }),
    );

    expect(saved.name).toBe('Renamed');
    expect(saved.variants.map((v) => [v.name, v.pricePaise])).toEqual([
      ['Regular', 5500],
      ['Jumbo', 9000],
    ]);
    expect(saved.variants[0]?.id).toBe(keep.id);
    expect(saved.translations).toEqual([
      { language: 'hi', field: 'name', value: 'नया' },
    ]);

    // The removed size is kept as deleted, so an old bill line can still point to it
    const removed = await testDb.db.itemVariant.findUniqueOrThrow({
      where: { id: drop.id },
    });

    expect(removed.deletedAt).not.toBeNull();
  });

  it('uses the id in the path, writes one audit row and one event, and keeps the old values in the audit row', async () => {
    const category = await addCategory('Audit');
    const created = await addItem(category.id, 'AUD', { name: 'Before' });

    await json(
      await call('PUT', `/menu-items/${created.id}`, {
        token: ownerToken,
        body: {
          ...itemBody(category.id, 'AUD'),
          id: newId(), // ignored: the path says which dish
          name: 'After',
          variants: created.variants,
        },
      }),
    );

    const audits = await testDb.db.auditLog.findMany({
      where: { entityId: created.id, action: 'menu_item.save' },
      orderBy: { createdAt: 'asc' },
    });
    const events = await testDb.db.event.findMany({
      where: { branchId, type: 'menu.changed', entityId: created.id },
    });

    expect(audits).toHaveLength(2);
    expect(JSON.parse(audits[1]?.before ?? '{}')).toMatchObject({
      name: 'Before',
    });
    expect(JSON.parse(audits[1]?.after ?? '{}')).toMatchObject({
      name: 'After',
    });
    expect(events).toHaveLength(2);
    expect(JSON.parse(events[0]?.payload ?? '{}')).toEqual({
      kind: 'item',
      ids: [created.id],
    });
  });

  it('writes nothing when a save fails half way', async () => {
    const category = await addCategory('Rollback');
    const mine = await addItem(category.id, 'MIN', { name: 'Mine' });
    const theirs = await addItem(category.id, 'THR');
    const response = await call('PUT', `/menu-items/${mine.id}`, {
      token: ownerToken,
      body: {
        ...itemBody(category.id, 'MIN'),
        id: mine.id,
        name: 'Changed',
        // A size that belongs to another dish
        variants: [{ ...theirs.variants[0]!, isDefault: true }],
      },
    });
    const after = await json<IMenuItemDetail>(
      await call('GET', `/menu-items/${mine.id}`, { token: ownerToken }),
    );

    expect(response.status).toBe(409);
    expect(after.name).toBe('Mine');
    expect(after.variants).toEqual(mine.variants);
  });

  it('refuses an id that is already used, and a change to a dish that is not there', async () => {
    const category = await addCategory('Ids');
    const created = await addItem(category.id, 'IDS');
    const again = await call('POST', '/menu-items', {
      token: ownerToken,
      body: { ...itemBody(category.id, 'IDT'), id: created.id },
    });
    const missing = await call('PUT', `/menu-items/${newId()}`, {
      token: ownerToken,
      body: itemBody(category.id, 'IDU'),
    });

    expect(again.status).toBe(409);
    expect(missing.status).toBe(404);
  });

  it('removes a dish with its sizes and translations, and it is gone from every list', async () => {
    const category = await addCategory('Removal');
    const created = await addItem(category.id, 'RMV', {
      translations: [{ language: 'kn', field: 'name', value: 'ಹೆಸರು' }],
    });
    const removed = await call('DELETE', `/menu-items/${created.id}`, {
      token: ownerToken,
    });
    const rows = await json<IMenuItemRow[]>(
      await call('GET', '/menu-items', { token: ownerToken }),
    );
    const variant = await testDb.db.itemVariant.findUniqueOrThrow({
      where: { id: created.variants[0]!.id },
    });
    const translations = await testDb.db.translation.count({
      where: { entityId: created.id, deletedAt: null },
    });

    expect(removed.status).toBe(204);
    expect(rows.some((r) => r.id === created.id)).toBe(false);
    expect(variant.deletedAt).not.toBeNull();
    expect(translations).toBe(0);
    expect(
      (await call('GET', `/menu-items/${created.id}`, { token: ownerToken }))
        .status,
    ).toBe(404);
  });
});

describe('the dish list', () => {
  it('filters by category (and what is under it), station and a search on name or code', async () => {
    const top = await addCategory('List top');
    const sub = await addCategory('List sub', top.id);
    const elsewhere = await addCategory('List elsewhere');
    const otherStation = await testDb.db.station.create({
      data: { branchId, name: 'Tandoor' },
    });
    const a = await addItem(top.id, 'LSA', { name: 'Paneer tikka' });
    const b = await addItem(sub.id, 'LSB', {
      name: 'Veg kebab',
      stationId: otherStation.id,
      serving: ALWAYS_SERVED,
    });
    const c = await addItem(elsewhere.id, 'LSC', { name: 'Paneer roll' });
    const ids = async (query: string) =>
      (
        await json<IMenuItemRow[]>(
          await call('GET', `/menu-items?${query}`, { token: ownerToken }),
        )
      )
        .map((row) => row.id)
        .sort();

    expect(await ids(`categoryId=${top.id}`)).toEqual([a.id, b.id].sort());
    expect(await ids(`categoryId=${sub.id}`)).toEqual([b.id]);
    expect(await ids(`stationId=${otherStation.id}`)).toEqual([b.id]);
    expect(await ids('q=paneer')).toEqual([a.id, c.id].sort());
    expect(await ids('q=lsb')).toEqual([b.id]);
    expect(await ids(`categoryId=${top.id}&q=paneer`)).toEqual([a.id]);
  });

  it('searches for % and _ as plain characters, not as wildcards', async () => {
    const category = await addCategory('Wildcards');

    await addItem(category.id, 'WLD', { name: 'Plain dish' });

    for (const q of ['%', '_']) {
      const rows = await json<IMenuItemRow[]>(
        await call('GET', `/menu-items?q=${encodeURIComponent(q)}`, {
          token: ownerToken,
        }),
      );

      expect(rows).toEqual([]);
    }
  });

  it('shows the price of the size shown first and how many sizes there are', async () => {
    const category = await addCategory('Rows');
    const created = await addItem(category.id, 'ROW', {
      variants: [
        { id: newId(), name: 'Half', pricePaise: 7000, isDefault: false },
        { id: newId(), name: 'Full', pricePaise: 13000, isDefault: true },
      ],
    });
    const rows = await json<IMenuItemRow[]>(
      await call('GET', `/menu-items?categoryId=${category.id}`, {
        token: ownerToken,
      }),
    );

    expect(rows).toEqual([
      expect.objectContaining({
        id: created.id,
        code: 'ROW',
        pricePaise: 13000,
        variantCount: 2,
        photoUrl: null,
      }),
    ]);
  });
});

describe('the catalogue', () => {
  it('gives the menu in the asked language, and English where a name is missing', async () => {
    const category = await json<ICategory>(
      await call('POST', '/categories', {
        token: ownerToken,
        body: {
          ...categoryBody('Catalogue tiffin'),
          translations: [{ language: 'kn', value: 'ತಿಂಡಿ' }],
        },
      }),
    );
    const translated = await addItem(category.id, 'CAT', {
      name: 'Idli',
      translations: [{ language: 'kn', field: 'name', value: 'ಇಡ್ಲಿ' }],
    });
    const untranslated = await addItem(category.id, 'CAU', { name: 'Vada' });
    const read = async (lang?: string) =>
      json<IMenuCatalogue>(
        await call('GET', `/menu/catalogue${lang ? `?lang=${lang}` : ''}`, {
          token: viewerToken,
        }),
      );
    const kannada = await read('kn');
    const english = await read();
    const nameOf = (c: IMenuCatalogue, id: string) =>
      c.items.find((i) => i.id === id)?.name;

    expect(kannada.language).toBe('kn');
    expect(nameOf(kannada, translated.id)).toBe('ಇಡ್ಲಿ');
    expect(nameOf(kannada, untranslated.id)).toBe('Vada');
    expect(kannada.categories.find((c) => c.id === category.id)?.name).toBe(
      'ತಿಂಡಿ',
    );
    expect(english.language).toBe('en');
    expect(nameOf(english, translated.id)).toBe('Idli');
  });

  it('lists sizes with prices, leaves out removed dishes, and marks every dish available for now', async () => {
    const category = await addCategory('Catalogue sizes');
    const live = await addItem(category.id, 'CSL', {
      variants: [
        { id: newId(), name: 'Regular', pricePaise: 4500, isDefault: true },
      ],
    });
    const gone = await addItem(category.id, 'CSG');

    await call('DELETE', `/menu-items/${gone.id}`, { token: ownerToken });

    const catalogue = await json<IMenuCatalogue>(
      await call('GET', '/menu/catalogue?orderType=parcel', {
        token: viewerToken,
      }),
    );
    const item = catalogue.items.find((i) => i.id === live.id);

    expect(catalogue.orderType).toBe('parcel');
    expect(catalogue.items.some((i) => i.id === gone.id)).toBe(false);
    expect(item).toMatchObject({
      code: 'CSL',
      isAvailable: true,
      unavailableUntil: null,
      quickKey: null,
      addonGroupIds: [],
      variants: [
        { id: live.variants[0]!.id, name: 'Regular', pricePaise: 4500 },
      ],
    });
    expect(catalogue.addonGroups).toEqual([]);
    expect(catalogue.combos).toEqual([]);
  });

  it('carries the number of the last menu event, so a screen knows what it already has', async () => {
    const before = await json<IMenuCatalogue>(
      await call('GET', '/menu/catalogue', { token: viewerToken }),
    );

    await addCategory('Version bump');

    const after = await json<IMenuCatalogue>(
      await call('GET', '/menu/catalogue', { token: viewerToken }),
    );
    const last = await testDb.db.event.findFirstOrThrow({
      where: { branchId, type: 'menu.changed' },
      orderBy: { seq: 'desc' },
    });

    expect(after.version).toBe(last.seq);
    expect(after.version).toBeGreaterThan(before.version);
  });

  it('refuses a language or an order type it does not know', async () => {
    for (const query of ['lang=xx', 'orderType=flying']) {
      const response = await call('GET', `/menu/catalogue?${query}`, {
        token: viewerToken,
      });

      expect(response.status).toBe(400);
    }
  });
});

describe('GST rates that dishes use', () => {
  it('cannot be removed while a dish uses them, and can when none does', async () => {
    const category = await addCategory('Tax guard');
    const unusedRate = await testDb.db.taxRate.create({
      data: { name: 'GST 12%', rateBp: 1200 },
    });

    await addItem(category.id, 'TAX');

    const all = await json<ITaxRate[]>(
      await call('GET', '/tax-rates', { token: ownerToken }),
    );
    const withoutUsed = all.filter((rate) => rate.id !== taxRateId);
    const refused = await call('PUT', '/tax-rates', {
      token: ownerToken,
      body: { rates: withoutUsed.length ? withoutUsed : [unusedRate] },
    });

    expect(refused.status).toBe(409);
    expect(await errorCodeOf(refused)).toBe('tax_rate.in_use');

    const allowed = await call('PUT', '/tax-rates', {
      token: ownerToken,
      body: {
        rates: all.filter((rate) => rate.id !== unusedRate.id),
      },
    });

    expect(allowed.status).toBe(200);
  });
});
