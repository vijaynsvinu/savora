import {
  ALWAYS_SERVED,
  newId,
  type IAddonGroup,
  type ICategory,
  type IMenuCatalogue,
  type IMenuItemDetail,
  type ISignInResponse,
  type TOrderType,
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
let branchA: string;
let branchB: string;
let ownerToken: string;
let viewerToken: string;
let viewerBToken: string;
let managerToken: string;
let categoryId: string;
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

async function errorOf(response: Response) {
  return (await readErrorBody(response)).error;
}

function groupBody(name: string, overrides: Record<string, unknown> = {}) {
  return {
    id: newId(),
    name,
    minPick: 0,
    maxPick: 2,
    addons: [
      { id: newId(), name: 'Extra raita', pricePaise: 2000 },
      { id: newId(), name: 'Papad', pricePaise: 1000 },
    ],
    ...overrides,
  };
}

async function addGroup(name: string, overrides: Record<string, unknown> = {}) {
  return json<IAddonGroup>(
    await call('POST', '/addon-groups', {
      token: ownerToken,
      body: groupBody(name, overrides),
    }),
  );
}

let codeNumber = 0;

async function addItem(
  overrides: Record<string, unknown> = {},
): Promise<IMenuItemDetail> {
  codeNumber += 1;

  return json<IMenuItemDetail>(
    await call('POST', '/menu-items', {
      token: ownerToken,
      body: {
        id: newId(),
        categoryId,
        code: `Q${codeNumber}`,
        name: `Priced dish ${codeNumber}`,
        description: null,
        foodType: 'veg',
        taxRateId,
        stationId,
        serving: ALWAYS_SERVED,
        variants: [
          { id: newId(), name: 'Regular', pricePaise: 10000, isDefault: true },
        ],
        translations: [],
        ...overrides,
      },
    }),
  );
}

function pricingBody(overrides: Record<string, unknown> = {}) {
  return {
    addonGroupIds: [] as string[],
    overrides: [] as unknown[],
    hiddenInBranchIds: [] as string[],
    ...overrides,
  };
}

async function savePricing(
  itemId: string,
  body: Record<string, unknown>,
  token = ownerToken,
): Promise<Response> {
  return call('PUT', `/menu-items/${itemId}/pricing`, { token, body });
}

async function catalogueFor(token: string, orderType: TOrderType) {
  return json<IMenuCatalogue>(
    await call('GET', `/menu/catalogue?orderType=${orderType}`, { token }),
  );
}

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchA = await createBranch(testDb.db);

  const mine = await testDb.db.branch.findUniqueOrThrow({
    where: { id: branchA },
  });

  // A second branch of the same business
  branchB = (
    await testDb.db.branch.create({
      data: { businessId: mine.businessId, name: 'Second', code: 'SEC' },
    })
  ).id;
  taxRateId = (
    await testDb.db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
  ).id;
  stationId = (
    await testDb.db.station.create({
      data: { branchId: branchA, name: 'Kitchen' },
    })
  ).id;
  await createStaff(testDb.db, {
    branchId: branchA,
    // The owner works on every branch
    permissions: ['menu.view', 'menu.manage', 'branch.all'],
    account: { username: 'boss', password: 'boss-password-1' },
  });
  await createStaff(testDb.db, {
    branchId: branchA,
    permissions: ['menu.view'],
    account: { username: 'viewer', password: 'viewer-password-1' },
  });
  await createStaff(testDb.db, {
    branchId: branchB,
    permissions: ['menu.view'],
    account: { username: 'viewerb', password: 'viewerb-password-1' },
  });
  // A manager of branch A: may manage the menu, but only works on their own branch
  await createStaff(testDb.db, {
    branchId: branchA,
    permissions: ['menu.view', 'menu.manage'],
    account: { username: 'manager', password: 'manager-password-1' },
  });
  ownerToken = await signIn('boss', 'boss-password-1');
  managerToken = await signIn('manager', 'manager-password-1');
  viewerToken = await signIn('viewer', 'viewer-password-1');
  viewerBToken = await signIn('viewerb', 'viewerb-password-1');
  categoryId = (
    await json<ICategory>(
      await call('POST', '/categories', {
        token: ownerToken,
        body: {
          id: newId(),
          parentId: null,
          name: 'Priced',
          colour: null,
          translations: [],
        },
      }),
    )
  ).id;
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('add-on groups', () => {
  it('needs a sign-in, and menu.manage to read and to change', async () => {
    const group = await addGroup('Access');

    expect((await call('GET', '/addon-groups')).status).toBe(401);
    expect(
      (await call('GET', '/addon-groups', { token: viewerToken })).status,
    ).toBe(403);
    expect(
      (await call('GET', '/addon-groups', { token: ownerToken })).status,
    ).toBe(200);

    for (const [method, path, body] of [
      ['POST', '/addon-groups', groupBody('Nope')],
      ['PUT', `/addon-groups/${group.id}`, groupBody('Nope')],
      ['DELETE', `/addon-groups/${group.id}`, undefined],
    ] as const) {
      const response = await call(method, path, { token: viewerToken, body });

      expect(response.status, `${method} ${path}`).toBe(403);
    }
  });

  it('saves a group with its add-ons in order, and lists it', async () => {
    const body = groupBody('Extras', { minPick: 1, maxPick: 2 });
    const created = await call('POST', '/addon-groups', {
      token: ownerToken,
      body,
    });
    const group = (await created.json()) as IAddonGroup;
    const list = await json<IAddonGroup[]>(
      await call('GET', '/addon-groups', { token: ownerToken }),
    );

    expect(created.status).toBe(201);
    expect(group).toEqual({
      id: body.id,
      name: 'Extras',
      minPick: 1,
      maxPick: 2,
      addons: body.addons,
    });
    expect(list.find((g) => g.id === body.id)).toEqual(group);
  });

  it('refuses a group whose rules or add-ons make no sense', async () => {
    const addon = { id: newId(), name: 'Papad', pricePaise: 1000 };
    const bad = [
      { minPick: 2, maxPick: 1 },
      { minPick: 3, maxPick: 3 }, // asks for more than the two add-ons there are
      { maxPick: 0 },
      { addons: [] },
      { addons: [addon, { ...addon, id: newId(), name: ' PAPAD ' }] },
      { addons: [addon, { ...addon, name: 'Other' }] },
      { addons: [{ ...addon, pricePaise: -1 }] },
    ];

    for (const overrides of bad) {
      const response = await call('POST', '/addon-groups', {
        token: ownerToken,
        body: groupBody('Bad', overrides),
      });

      expect(response.status, JSON.stringify(overrides)).toBe(400);
      expect((await errorOf(response)).code).toBe('validation.failed');
    }
  });

  it('changes a group, keeps the add-ons that stay and removes the rest, with the id from the path', async () => {
    const group = await addGroup('Changeable');
    const [keep] = group.addons;
    const saved = await json<IAddonGroup>(
      await call('PUT', `/addon-groups/${group.id}`, {
        token: ownerToken,
        body: {
          ...groupBody('Renamed', { minPick: 0, maxPick: 3 }),
          id: newId(), // ignored: the path says which group
          addons: [
            { ...keep, pricePaise: 2500 },
            { id: newId(), name: 'Sweet', pricePaise: 3000 },
          ],
        },
      }),
    );

    expect(saved).toMatchObject({ id: group.id, name: 'Renamed', maxPick: 3 });
    expect(saved.addons.map((a) => [a.name, a.pricePaise])).toEqual([
      ['Extra raita', 2500],
      ['Sweet', 3000],
    ]);
    expect(saved.addons[0]?.id).toBe(keep?.id);

    const removed = await testDb.db.addon.findUniqueOrThrow({
      where: { id: group.addons[1]!.id },
    });

    expect(removed.deletedAt).not.toBeNull();
  });

  it('answers 404 for a group that is not there, and 409 for an id that is used or an add-on of another group', async () => {
    const group = await addGroup('Clash one');
    const other = await addGroup('Clash two');
    const missing = await call('PUT', `/addon-groups/${newId()}`, {
      token: ownerToken,
      body: groupBody('x'),
    });
    const again = await call('POST', '/addon-groups', {
      token: ownerToken,
      body: { ...groupBody('Twice'), id: group.id },
    });
    const stolen = await call('PUT', `/addon-groups/${group.id}`, {
      token: ownerToken,
      body: { ...groupBody('Clash one'), addons: [other.addons[0]] },
    });
    const after = await json<IAddonGroup[]>(
      await call('GET', '/addon-groups', { token: ownerToken }),
    );

    expect(missing.status).toBe(404);
    expect(again.status).toBe(409);
    expect(stolen.status).toBe(409);
    expect(after.find((g) => g.id === other.id)?.addons).toEqual(other.addons);
  });

  it('writes an audit row and a menu.changed event for the group', async () => {
    const group = await addGroup('Audited');
    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { entityId: group.id, action: 'addon_group.save' },
    });
    const event = await testDb.db.event.findFirstOrThrow({
      where: { branchId: branchA, type: 'menu.changed', entityId: group.id },
    });

    expect(JSON.parse(audit.before ?? 'null')).toBeNull();
    expect(JSON.parse(audit.after ?? '{}')).toMatchObject({ name: 'Audited' });
    expect(JSON.parse(event.payload)).toEqual({
      kind: 'addon_group',
      ids: [group.id],
    });
  });

  it('removes a group and takes it off every dish', async () => {
    const group = await addGroup('Doomed');
    const item = await addItem();

    await json(
      await savePricing(item.id, pricingBody({ addonGroupIds: [group.id] })),
    );

    const removed = await call('DELETE', `/addon-groups/${group.id}`, {
      token: ownerToken,
    });
    const detail = await json<IMenuItemDetail>(
      await call('GET', `/menu-items/${item.id}`, { token: ownerToken }),
    );
    const catalogue = await catalogueFor(viewerToken, 'table');
    const list = await json<IAddonGroup[]>(
      await call('GET', '/addon-groups', { token: ownerToken }),
    );

    expect(removed.status).toBe(204);
    expect(detail.addonGroupIds).toEqual([]);
    expect(catalogue.addonGroups.some((g) => g.id === group.id)).toBe(false);
    expect(list.some((g) => g.id === group.id)).toBe(false);
    expect(
      (await call('DELETE', `/addon-groups/${group.id}`, { token: ownerToken }))
        .status,
    ).toBe(404);
  });
});

describe("saving a dish's pricing", () => {
  it('needs menu.manage', async () => {
    const item = await addItem();

    expect(
      (await savePricing(item.id, pricingBody(), viewerToken)).status,
    ).toBe(403);
    expect(
      (
        await call('PUT', `/menu-items/${item.id}/pricing`, {
          body: pricingBody(),
        })
      ).status,
    ).toBe(401);
  });

  it('saves groups in order, prices and hidden branches, and shows them on the dish', async () => {
    const first = await addGroup('Order one');
    const second = await addGroup('Order two');
    const item = await addItem();
    const variantId = item.variants[0]!.id;
    const body = pricingBody({
      addonGroupIds: [second.id, first.id],
      overrides: [
        { variantId, branchId: null, orderType: 'parcel', pricePaise: 9000 },
        { variantId, branchId: branchB, orderType: null, pricePaise: 11000 },
      ],
      hiddenInBranchIds: [branchB],
    });
    const saved = await json<IMenuItemDetail>(await savePricing(item.id, body));
    const again = await json<IMenuItemDetail>(
      await call('GET', `/menu-items/${item.id}`, { token: ownerToken }),
    );

    expect(saved.addonGroupIds).toEqual([second.id, first.id]);
    expect(saved.hiddenInBranchIds).toEqual([branchB]);
    expect(saved.overrides).toHaveLength(2);
    expect(saved.overrides).toEqual(
      expect.arrayContaining(body.overrides as never[]),
    );
    expect(again).toEqual(saved);
  });

  it('writes one audit row with the before and after, and one menu.changed event', async () => {
    const group = await addGroup('Pricing audit');
    const item = await addItem();

    await json(
      await savePricing(item.id, pricingBody({ addonGroupIds: [group.id] })),
    );

    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { entityId: item.id, action: 'menu_item.pricing' },
    });
    const events = await testDb.db.event.findMany({
      where: { branchId: branchA, type: 'menu.changed', entityId: item.id },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(audit.before ?? '{}')).toMatchObject({
      addonGroupIds: [],
    });
    expect(JSON.parse(audit.after ?? '{}')).toMatchObject({
      addonGroupIds: [group.id],
    });
    expect(JSON.parse(events[0]?.payload ?? '{}')).toEqual({
      kind: 'item',
      ids: [item.id],
    });
  });

  it('replaces the lists on every save: what is not sent is removed', async () => {
    const group = await addGroup('Replace');
    const item = await addItem();
    const variantId = item.variants[0]!.id;

    await json(
      await savePricing(
        item.id,
        pricingBody({
          addonGroupIds: [group.id],
          overrides: [
            { variantId, branchId: branchA, orderType: null, pricePaise: 1 },
            { variantId, branchId: null, orderType: 'token', pricePaise: 2 },
          ],
          hiddenInBranchIds: [branchA, branchB],
        }),
      ),
    );

    const saved = await json<IMenuItemDetail>(
      await savePricing(
        item.id,
        pricingBody({
          overrides: [
            { variantId, branchId: branchA, orderType: null, pricePaise: 5 },
          ],
          hiddenInBranchIds: [branchB],
        }),
      ),
    );

    expect(saved.addonGroupIds).toEqual([]);
    expect(saved.overrides).toEqual([
      { variantId, branchId: branchA, orderType: null, pricePaise: 5 },
    ]);
    expect(saved.hiddenInBranchIds).toEqual([branchB]);

    // Offering the same group again brings it back
    const back = await json<IMenuItemDetail>(
      await savePricing(item.id, pricingBody({ addonGroupIds: [group.id] })),
    );

    expect(back.addonGroupIds).toEqual([group.id]);
  });

  it('refuses a size, branch or group that is not there', async () => {
    const item = await addItem();
    const other = await addItem();
    const variantId = item.variants[0]!.id;
    const strangerBranch = await createBranch(testDb.db);
    const cases: [Record<string, unknown>, string][] = [
      [
        {
          overrides: [
            {
              variantId: other.variants[0]!.id,
              branchId: null,
              orderType: 'parcel',
              pricePaise: 1,
            },
          ],
        },
        'variantId',
      ],
      [
        {
          overrides: [
            { variantId, branchId: newId(), orderType: null, pricePaise: 1 },
          ],
        },
        'branchId',
      ],
      [
        {
          overrides: [
            {
              variantId,
              branchId: strangerBranch,
              orderType: null,
              pricePaise: 1,
            },
          ],
        },
        'branchId',
      ],
      [{ hiddenInBranchIds: [strangerBranch] }, 'hiddenInBranchIds'],
      [{ addonGroupIds: [newId()] }, 'addonGroupIds'],
    ];

    for (const [overrides, field] of cases) {
      const response = await savePricing(item.id, pricingBody(overrides));

      expect(response.status, field).toBe(400);
      expect(await errorOf(response)).toMatchObject({
        code: 'menu.unknown_reference',
        details: { field },
      });
    }
  });

  it('refuses a body that is not valid', async () => {
    const item = await addItem();
    const variantId = item.variants[0]!.id;
    const price = { variantId, branchId: null, orderType: 'parcel' };
    const bad = [
      // Neither a branch nor an order type: that is the size's own price
      { overrides: [{ ...price, orderType: null, pricePaise: 1 }] },
      { overrides: [{ ...price, pricePaise: -1 }] },
      { overrides: [{ ...price, orderType: 'flying', pricePaise: 1 }] },
      // The same size, branch and order type twice
      {
        overrides: [
          { ...price, pricePaise: 1 },
          { ...price, pricePaise: 2 },
        ],
      },
      {
        addonGroupIds: [
          newId(),
          newId(),
          newId(),
          newId(),
          newId(),
          newId(),
          newId(),
          newId(),
          newId(),
          newId(),
          newId(),
        ],
      },
      { hiddenInBranchIds: [branchB, branchB] },
    ];

    for (const overrides of bad) {
      const response = await savePricing(item.id, pricingBody(overrides));

      expect(response.status, JSON.stringify(overrides)).toBe(400);
    }
  });

  it('answers 404 for a dish that is not there or was removed', async () => {
    const item = await addItem();

    await call('DELETE', `/menu-items/${item.id}`, { token: ownerToken });

    expect((await savePricing(newId(), pricingBody())).status).toBe(404);
    expect((await savePricing(item.id, pricingBody())).status).toBe(404);
  });

  it('drops the prices of a size that is removed, and of a dish that is removed', async () => {
    const keep = { id: newId(), name: 'Half', pricePaise: 6000 };
    const drop = { id: newId(), name: 'Full', pricePaise: 11000 };
    const item = await addItem({
      variants: [
        { ...keep, isDefault: true },
        { ...drop, isDefault: false },
      ],
    });

    await json(
      await savePricing(
        item.id,
        pricingBody({
          overrides: [
            {
              variantId: keep.id,
              branchId: null,
              orderType: 'parcel',
              pricePaise: 1,
            },
            {
              variantId: drop.id,
              branchId: null,
              orderType: 'parcel',
              pricePaise: 2,
            },
          ],
        }),
      ),
    );

    const resaved = await json<IMenuItemDetail>(
      await call('PUT', `/menu-items/${item.id}`, {
        token: ownerToken,
        body: {
          id: item.id,
          categoryId,
          code: item.code,
          name: item.name,
          description: null,
          foodType: 'veg',
          taxRateId,
          stationId,
          serving: ALWAYS_SERVED,
          variants: [{ ...keep, isDefault: true }],
          translations: [],
        },
      }),
    );

    expect(resaved.overrides.map((o) => o.variantId)).toEqual([keep.id]);

    await call('DELETE', `/menu-items/${item.id}`, { token: ownerToken });

    const live = await testDb.db.priceOverride.count({
      where: { variantId: { in: [keep.id, drop.id] }, deletedAt: null },
    });

    expect(live).toBe(0);
  });
});

describe('the catalogue with prices, hiding and add-ons', () => {
  async function priceOf(token: string, orderType: TOrderType, itemId: string) {
    const catalogue = await catalogueFor(token, orderType);

    return catalogue.items.find((i) => i.id === itemId)?.variants[0]
      ?.pricePaise;
  }

  it('picks the price in the order of the rules, for every branch and order type', async () => {
    const item = await addItem(); // the size's own price is 100 rupees
    const variantId = item.variants[0]!.id;

    await json(
      await savePricing(
        item.id,
        pricingBody({
          overrides: [
            // Every branch, parcel only
            {
              variantId,
              branchId: null,
              orderType: 'parcel',
              pricePaise: 9000,
            },
            // Branch A, every order type
            { variantId, branchId: branchA, orderType: null, pricePaise: 8000 },
            // Branch A, parcel
            {
              variantId,
              branchId: branchA,
              orderType: 'parcel',
              pricePaise: 7000,
            },
          ],
        }),
      ),
    );

    // Branch A: its own parcel price, then its own any-type price
    expect(await priceOf(viewerToken, 'parcel', item.id)).toBe(7000);
    expect(await priceOf(viewerToken, 'table', item.id)).toBe(8000);
    expect(await priceOf(viewerToken, 'delivery', item.id)).toBe(8000);
    // Branch B has no price of its own: the every-branch parcel price, then the size's own price
    expect(await priceOf(viewerBToken, 'parcel', item.id)).toBe(9000);
    expect(await priceOf(viewerBToken, 'table', item.id)).toBe(10000);
    expect(await priceOf(viewerBToken, 'token', item.id)).toBe(10000);
  });

  it('leaves a dish out of the branches that hide it, and only those', async () => {
    const item = await addItem();

    await json(
      await savePricing(item.id, pricingBody({ hiddenInBranchIds: [branchB] })),
    );

    const inA = await catalogueFor(viewerToken, 'table');
    const inB = await catalogueFor(viewerBToken, 'table');

    expect(inA.items.some((i) => i.id === item.id)).toBe(true);
    expect(inB.items.some((i) => i.id === item.id)).toBe(false);

    await json(await savePricing(item.id, pricingBody()));

    const backInB = await catalogueFor(viewerBToken, 'table');

    expect(backInB.items.some((i) => i.id === item.id)).toBe(true);
  });

  it('gives each dish its groups in order, and only the groups of dishes that are shown', async () => {
    const used = await addGroup('Used group');
    const hiddenOnly = await addGroup('Hidden only group');
    const shown = await addItem();
    const hidden = await addItem();

    await json(
      await savePricing(shown.id, pricingBody({ addonGroupIds: [used.id] })),
    );
    await json(
      await savePricing(
        hidden.id,
        pricingBody({
          addonGroupIds: [hiddenOnly.id],
          hiddenInBranchIds: [branchB],
        }),
      ),
    );

    const inB = await catalogueFor(viewerBToken, 'table');
    const inA = await catalogueFor(viewerToken, 'table');

    expect(inB.items.find((i) => i.id === shown.id)?.addonGroupIds).toEqual([
      used.id,
    ]);
    expect(inB.addonGroups.some((g) => g.id === used.id)).toBe(true);
    expect(inB.addonGroups.some((g) => g.id === hiddenOnly.id)).toBe(false);
    expect(inA.addonGroups.some((g) => g.id === hiddenOnly.id)).toBe(true);
    expect(inA.addonGroups.find((g) => g.id === used.id)).toEqual(used);
  });
});

describe('telling every branch', () => {
  it('sends a menu change to each branch of the business, with its own event number', async () => {
    const before = await catalogueFor(viewerBToken, 'table');
    const item = await addItem();

    await json(
      await savePricing(item.id, pricingBody({ hiddenInBranchIds: [branchB] })),
    );

    const eventsInB = await testDb.db.event.findMany({
      where: { branchId: branchB, type: 'menu.changed', entityId: item.id },
    });
    const after = await catalogueFor(viewerBToken, 'table');

    // Branch B did not make the change, and still hears about it
    expect(eventsInB.length).toBeGreaterThanOrEqual(2);
    expect(after.version).toBeGreaterThan(before.version);
  });

  it('tells about the dishes that offered a group when it is removed', async () => {
    const group = await addGroup('Told about');
    const item = await addItem();

    await json(
      await savePricing(item.id, pricingBody({ addonGroupIds: [group.id] })),
    );
    await call('DELETE', `/addon-groups/${group.id}`, { token: ownerToken });

    const events = await testDb.db.event.findMany({
      where: { branchId: branchA, type: 'menu.changed', entity: 'item' },
      orderBy: { seq: 'desc' },
      take: 1,
    });

    expect(JSON.parse(events[0]?.payload ?? '{}')).toEqual({
      kind: 'item',
      ids: [item.id],
    });
  });
});

describe('a branch manager works on their own branch only', () => {
  it('may price and hide a dish in their own branch', async () => {
    const item = await addItem();
    const variantId = item.variants[0]!.id;
    const saved = await json<IMenuItemDetail>(
      await savePricing(
        item.id,
        pricingBody({
          overrides: [
            {
              variantId,
              branchId: branchA,
              orderType: 'parcel',
              pricePaise: 7000,
            },
          ],
          hiddenInBranchIds: [branchA],
        }),
        managerToken,
      ),
    );

    expect(saved.overrides).toHaveLength(1);
    expect(saved.hiddenInBranchIds).toEqual([branchA]);
  });

  it('is refused a price or hiding for another branch, for every branch, and saves nothing', async () => {
    const item = await addItem();
    const variantId = item.variants[0]!.id;
    const refused = [
      {
        overrides: [
          { variantId, branchId: branchB, orderType: null, pricePaise: 1 },
        ],
      },
      {
        overrides: [
          { variantId, branchId: null, orderType: 'parcel', pricePaise: 1 },
        ],
      },
      { hiddenInBranchIds: [branchB] },
      // Own branch in the same save does not make the rest allowed
      {
        overrides: [
          { variantId, branchId: branchA, orderType: null, pricePaise: 2 },
          { variantId, branchId: branchB, orderType: null, pricePaise: 3 },
        ],
      },
    ];

    for (const overrides of refused) {
      const response = await savePricing(
        item.id,
        pricingBody(overrides),
        managerToken,
      );

      expect(response.status, JSON.stringify(overrides)).toBe(403);
      expect((await errorOf(response)).code).toBe('auth.forbidden');
    }

    const after = await json<IMenuItemDetail>(
      await call('GET', `/menu-items/${item.id}`, { token: ownerToken }),
    );

    expect(after.overrides).toEqual([]);
    expect(after.hiddenInBranchIds).toEqual([]);
  });

  it('may send back the whole list, with the others unchanged, and change only their own branch', async () => {
    const item = await addItem();
    const variantId = item.variants[0]!.id;
    const owners = [
      { variantId, branchId: branchB, orderType: null, pricePaise: 11000 },
      { variantId, branchId: null, orderType: 'parcel', pricePaise: 9000 },
    ];

    await json(
      await savePricing(
        item.id,
        pricingBody({ overrides: owners, hiddenInBranchIds: [branchB] }),
      ),
    );

    const own = {
      variantId,
      branchId: branchA,
      orderType: null,
      pricePaise: 8000,
    };
    const saved = await json<IMenuItemDetail>(
      await savePricing(
        item.id,
        pricingBody({
          overrides: [...owners, own],
          hiddenInBranchIds: [branchB, branchA],
        }),
        managerToken,
      ),
    );

    expect(saved.overrides).toHaveLength(3);
    expect(saved.overrides).toEqual(expect.arrayContaining([...owners, own]));

    // The same list with the owner's branch B price changed is refused
    const changed = await savePricing(
      item.id,
      pricingBody({
        overrides: [{ ...owners[0], pricePaise: 1 }, owners[1], own],
        hiddenInBranchIds: [branchB, branchA],
      }),
      managerToken,
    );

    expect(changed.status).toBe(403);
  });

  it('leaves what the owner set for other branches, and for every branch, as it was', async () => {
    const item = await addItem();
    const variantId = item.variants[0]!.id;
    const owners = [
      { variantId, branchId: branchB, orderType: null, pricePaise: 11000 },
      { variantId, branchId: null, orderType: 'parcel', pricePaise: 9000 },
    ];

    await json(
      await savePricing(
        item.id,
        pricingBody({ overrides: owners, hiddenInBranchIds: [branchB] }),
      ),
    );

    // The manager saves their own branch, sending nothing for the rest
    const saved = await json<IMenuItemDetail>(
      await savePricing(
        item.id,
        pricingBody({
          overrides: [
            { variantId, branchId: branchA, orderType: null, pricePaise: 8000 },
          ],
          hiddenInBranchIds: [branchA],
        }),
        managerToken,
      ),
    );

    expect(saved.overrides).toHaveLength(3);
    expect(saved.overrides).toEqual(expect.arrayContaining(owners));
    expect([...saved.hiddenInBranchIds].sort()).toEqual(
      [branchA, branchB].sort(),
    );

    // And showing the dish again in their own branch leaves branch B hidden
    const shown = await json<IMenuItemDetail>(
      await savePricing(item.id, pricingBody(), managerToken),
    );

    expect(shown.hiddenInBranchIds).toEqual([branchB]);
    expect(shown.overrides).toHaveLength(2);
    expect(shown.overrides).toEqual(expect.arrayContaining(owners));
  });
});
