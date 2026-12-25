import {
  SETUP_CODE_HEADER,
  saveMenuItemBodySchema,
  shortCodeSchema,
  type ISetupStatus,
  type ISignInResponse,
} from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SOUTH_INDIAN_MENU } from '../../src/modules/menu/sampleMenu.data';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  TEST_SETUP_CODE,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db, TEST_SETUP_CODE));
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

function call(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<Response> {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      [SETUP_CODE_HEADER]: TEST_SETUP_CODE,
      ...(token ? { Authorization: `Bearer ${token}` } : undefined),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json<T>(response: Response): Promise<T> {
  expect(response.status, await response.clone().text()).toBeLessThan(300);

  return (await response.json()) as T;
}

const step = (name: string, body: unknown) =>
  call('PUT', `/setup/steps/${name}`, body);
const sample = { template: 'south_indian' };

async function setUpShop(gstScheme = 'regular'): Promise<void> {
  await json(
    await step('restaurant', {
      business: { name: 'Hotel', nameOnBills: null, gstin: null },
      branch: {
        name: 'Main branch',
        address: '12 Temple Road',
        city: 'Mysuru',
        state: 'Karnataka',
        pinCode: '570001',
        phone: '9876543210',
        email: null,
        fssaiNo: null,
        upiId: null,
      },
      branchCode: 'MNH',
    }),
  );
  await json(
    await step('tax', {
      tax: { gstScheme, priceMode: 'exclusive', roundOff: 'nearest_rupee' },
    }),
  );
  await json(
    await step('people', {
      owner: {
        name: 'Ravi',
        phone: null,
        username: 'ravi',
        password: 'ravi-password-1',
        pin: '1111',
      },
      staff: [],
    }),
  );
}

async function signIn(): Promise<string> {
  const response = await call('POST', '/auth/password', {
    username: 'ravi',
    password: 'ravi-password-1',
  });

  return (await json<ISignInResponse>(response)).token;
}

const loadedDishes = () =>
  testDb.db.menuItem.findMany({
    where: { deletedAt: null },
    select: {
      code: true,
      foodType: true,
      taxRate: { select: { rateBp: true } },
      station: { select: { name: true } },
      variants: { select: { pricePaise: true, isDefault: true } },
    },
  });

describe('the sample menu itself', () => {
  const dishes = SOUTH_INDIAN_MENU.flatMap((c) => c.dishes);

  it('has 48 dishes with their own codes and names', () => {
    expect(dishes).toHaveLength(48);
    expect(new Set(dishes.map(([code]) => code)).size).toBe(48);
    expect(new Set(dishes.map(([, name]) => name)).size).toBe(48);
  });

  it('holds every dish to the limits of the item editor', () => {
    for (const [code, name, pricePaise] of dishes) {
      expect(shortCodeSchema.safeParse(code).success, code).toBe(true);
      expect(saveMenuItemBodySchema.shape.name.safeParse(name).success).toBe(
        true,
      );
      expect(pricePaise % 100).toBe(0);
      expect(pricePaise).toBeGreaterThan(0);
    }
  });
});

describe('the sample menu in first-run setup', () => {
  it('loads a working menu, and setup finishes', async () => {
    await setUpShop();

    const status = await json<ISetupStatus>(await step('menu', sample));

    expect(status.steps.menu).toBe(true);
    await json(await call('POST', '/setup/finish'));

    const dishes = await loadedDishes();

    expect(dishes).toHaveLength(48);
    expect(dishes[0]).toMatchObject({
      foodType: 'veg',
      taxRate: { rateBp: 500 },
      station: { name: 'Main kitchen' },
      variants: [{ isDefault: true }],
    });

    const catalogue = await json<{ items: unknown[] }>(
      await call('GET', '/menu/catalogue', undefined, await signIn()),
    );

    expect(catalogue.items).toHaveLength(48);
  });

  it.each(['composition', 'none'])(
    'gives a shop with GST %s the 0% rate',
    async (scheme) => {
      await setUpShop(scheme);
      await json(await step('menu', sample));

      expect((await loadedDishes())[0]!.taxRate.rateBp).toBe(0);
    },
  );

  it.each([
    ['regular', 'composition', 0],
    ['none', 'regular', 500],
  ])(
    'moves the dishes when GST changes from %s to %s',
    async (first, then, rateBp) => {
      await setUpShop(first);
      await json(await step('menu', sample));
      await json(
        await step('tax', {
          tax: {
            gstScheme: then,
            priceMode: 'exclusive',
            roundOff: 'nearest_rupee',
          },
        }),
      );

      const rates = (await loadedDishes()).map((d) => d.taxRate.rateBp);

      expect(new Set(rates)).toEqual(new Set([rateBp]));
    },
  );

  it('gives the right rate after the scheme was switched before loading', async () => {
    await setUpShop('regular');
    await json(
      await step('tax', {
        tax: {
          gstScheme: 'composition',
          priceMode: 'exclusive',
          roundOff: 'nearest_rupee',
        },
      }),
    );
    await json(await step('menu', sample));

    expect((await loadedDishes())[0]!.taxRate.rateBp).toBe(0);
  });

  it('leaves a dish’s own rate alone when the scheme is saved unchanged', async () => {
    await setUpShop();
    await json(await step('menu', sample));

    const zero = await testDb.db.taxRate.create({
      data: { name: 'No GST', rateBp: 0 },
    });

    await testDb.db.menuItem.updateMany({
      where: { code: 'IDL' },
      data: { taxRateId: zero.id },
    });
    await json(
      await step('tax', {
        tax: {
          gstScheme: 'regular',
          priceMode: 'inclusive',
          roundOff: 'none',
        },
      }),
    );

    expect(
      (await loadedDishes()).find((d) => d.code === 'IDL')!.taxRate.rateBp,
    ).toBe(0);
  });

  it('writes nothing when saved again, with one audit row', async () => {
    await setUpShop();
    await json(await step('menu', sample));
    await json(await step('menu', sample));

    expect(await loadedDishes()).toHaveLength(48);
    expect(
      await testDb.db.auditLog.count({ where: { action: 'menu.sample' } }),
    ).toBe(1);
    expect(await testDb.db.category.count()).toBe(7);
    expect(await testDb.db.station.count()).toBe(1);
  });

  it('is not needed to finish, and the shop still has a kitchen', async () => {
    await setUpShop();

    expect((await call('POST', '/setup/finish')).status).toBe(200);
    expect(await testDb.db.station.count()).toBe(1);
  });

  it('closes with the rest of setup', async () => {
    await setUpShop();
    await json(await call('POST', '/setup/finish'));

    expect((await step('menu', sample)).status).toBe(409);
  });
});

describe('the sample menu after setup', () => {
  async function ready(): Promise<string> {
    await setUpShop();
    await json(await call('POST', '/setup/finish'));

    return signIn();
  }

  it('loads into an empty menu and tells the devices', async () => {
    const token = await ready();
    const result = await json(
      await call('POST', '/menu/sample', sample, token),
    );

    expect(result).toEqual({ created: 48, updated: 0, skipped: 0 });
    expect(
      await testDb.db.event.count({ where: { type: 'menu.changed' } }),
    ).toBe(1);
  });

  it('is refused when the menu already has a dish', async () => {
    const token = await ready();

    await json(await call('POST', '/menu/sample', sample, token));
    await testDb.db.menuItem.updateMany({
      where: { code: { not: 'IDL' } },
      data: { deletedAt: new Date() },
    });

    const again = await call('POST', '/menu/sample', sample, token);

    expect(again.status).toBe(409);
    expect((await readErrorBody(again)).error.code).toBe('menu.not_empty');
  });

  it('saves nothing when a write fails halfway', async () => {
    const token = await ready();

    await testDb.db.$executeRawUnsafe(
      `CREATE TRIGGER no_sizes BEFORE INSERT ON ItemVariant BEGIN SELECT RAISE(ABORT, 'no'); END`,
    );

    expect((await call('POST', '/menu/sample', sample, token)).status).toBe(
      500,
    );
    expect(await testDb.db.menuItem.count()).toBe(0);
    expect(await testDb.db.category.count()).toBe(0);
  });

  it('needs a known template and a signed-in person', async () => {
    const token = await ready();

    expect(
      (await call('POST', '/menu/sample', { template: 'thai' }, token)).status,
    ).toBe(400);
    expect((await call('POST', '/menu/sample', sample)).status).toBe(401);
  });
});
