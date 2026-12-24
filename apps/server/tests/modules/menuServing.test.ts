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
  type TServing,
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
let branchId: string;
let token: string;
let categoryId: string;
let taxRateId: string;
let stationId: string;
let codeNumber = 0;

const lunch: TServing = {
  times: [{ name: 'Lunch', from: '12:00', to: '15:30' }],
  days: ['mon', 'sat'],
};
// 2026-12-26 is a Saturday
const saturday = (time: string) => new Date(`2026-12-26T${time}:00+05:30`);

async function call(
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) headers.Authorization = `Bearer ${token}`;

  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json<T>(response: Response): Promise<T> {
  expect(response.status, await response.clone().text()).toBeLessThan(300);

  return (await response.json()) as T;
}

function dishBody(serving: unknown) {
  codeNumber += 1;

  return {
    id: newId(),
    categoryId,
    code: `S${codeNumber}`,
    name: `Timed ${codeNumber}`,
    description: null,
    foodType: 'veg',
    taxRateId,
    stationId,
    serving,
    variants: [
      { id: newId(), name: 'Regular', pricePaise: 10000, isDefault: true },
    ],
    translations: [],
  };
}

const addDish = async (serving: TServing = ALWAYS_SERVED) =>
  json<IMenuItemDetail>(await call('POST', '/menu-items', dishBody(serving)));

async function addCombo(dish: IMenuItemDetail, serving: TServing) {
  codeNumber += 1;

  const body = {
    id: newId(),
    name: `Meal ${codeNumber}`,
    code: `M${codeNumber}`,
    categoryId,
    pricePaise: 15000,
    taxRateId,
    isOnSale: true,
    serving,
    fixedParts: [{ variantId: dish.variants[0]!.id, quantity: 1 }],
    choiceGroups: [],
    translations: [],
  };

  return {
    body,
    combo: await json<ICombo>(await call('POST', '/combos', body)),
  };
}

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  taxRateId = (
    await testDb.db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
  ).id;
  stationId = (
    await testDb.db.station.create({ data: { branchId, name: 'Kitchen' } })
  ).id;
  await createStaff(testDb.db, {
    branchId,
    permissions: ['menu.view', 'menu.manage'],
    account: { username: 'boss', password: 'boss-password-1' },
  });
  token = (
    await json<ISignInResponse>(
      await call('POST', '/auth/password', {
        username: 'boss',
        password: 'boss-password-1',
      }),
    )
  ).token;
  categoryId = (
    await json<ICategory>(
      await call('POST', '/categories', {
        id: newId(),
        parentId: null,
        name: 'Meals',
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

describe('saving serving times', () => {
  it('saves a dish with its times and days, and returns them everywhere', async () => {
    const dish = await addDish(lunch);
    const row = (
      await json<IMenuItemRow[]>(await call('GET', '/menu-items'))
    ).find((r) => r.id === dish.id);
    const listed = (
      await json<IMenuCatalogue>(await call('GET', '/menu/catalogue'))
    ).items.find((i) => i.id === dish.id);

    expect(dish.serving).toEqual(lunch);
    expect(row?.serving).toEqual(lunch);
    // Listed whatever the time is: the screens decide what to show
    expect(listed).toMatchObject({ serving: lunch, isAvailable: true });
  });

  it('replaces the times on a save, and keeps one row for each place', async () => {
    const dish = await addDish(lunch);
    const body = { ...dishBody(ALWAYS_SERVED), id: dish.id, code: dish.code };
    const two: TServing = {
      ...ALWAYS_SERVED,
      times: [
        { name: 'Breakfast', from: '07:00', to: '11:00' },
        { name: 'Evening', from: '16:00', to: '19:00' },
      ],
    };
    const save = async (serving: TServing) =>
      json<IMenuItemDetail>(
        await call('PUT', `/menu-items/${dish.id}`, {
          ...body,
          variants: dish.variants,
          serving,
        }),
      );

    expect((await save(two)).serving).toEqual(two);
    expect((await save(ALWAYS_SERVED)).serving).toEqual(ALWAYS_SERVED);
    expect((await save(lunch)).serving).toEqual(lunch);
    // Fewer times and then more again brings the second row back
    expect((await save(two)).serving).toEqual(two);
    expect((await save(lunch)).serving).toEqual(lunch);
    expect((await save(two)).serving).toEqual(two);
    expect(
      await testDb.db.itemServingTime.count({ where: { itemId: dish.id } }),
    ).toBe(2);
  });

  it('needs the field, a day, and a start that is not the end', async () => {
    for (const serving of [
      undefined,
      { times: [], days: [] },
      { days: ['mon'], times: [{ name: 'A', from: '09:00', to: '09:00' }] },
    ]) {
      const response = await call('POST', '/menu-items', dishBody(serving));

      expect(response.status).toBe(400);
      expect((await readErrorBody(response)).error.code).toBe(
        'validation.failed',
      );
    }
  });

  it('saves and copies them for a combo, and removes them with it', async () => {
    const { combo } = await addCombo(await addDish(), lunch);
    const copy = await json<ICombo>(
      await call('POST', `/combos/${combo.id}/copy`, { newId: newId() }),
    );
    const row = (await json<IComboRow[]>(await call('GET', '/combos'))).find(
      (r) => r.id === combo.id,
    );

    expect(combo.serving).toEqual(lunch);
    expect(copy.serving).toEqual(lunch);
    expect(row?.serving).toEqual(lunch);
    expect(
      (
        await json<IMenuCatalogue>(await call('GET', '/menu/catalogue'))
      ).items.find((i) => i.id === combo.id),
    ).toMatchObject({ serving: lunch });
    expect((await call('DELETE', `/combos/${combo.id}`)).status).toBe(204);
    expect(
      await testDb.db.itemServingTime.count({
        where: { itemId: combo.id, deletedAt: null },
      }),
    ).toBe(0);
  });
});

describe('adding outside the serving times', () => {
  it('is refused with 409 dish.not_served_now', async () => {
    const dish = await addDish(lunch);
    const check = (at: Date) =>
      assertDishAvailable(testDb.db, branchId, dish.id, at);

    await check(saturday('12:00'));
    await expect(check(saturday('15:30'))).rejects.toMatchObject({
      statusCode: 409,
      code: 'dish.not_served_now',
      details: { itemId: dish.id },
    });
    // Sunday is not one of its days
    await expect(
      check(new Date('2026-12-27T13:00:00+05:30')),
    ).rejects.toMatchObject({ code: 'dish.not_served_now' });
  });

  it('counts only the combo’s own times, not those of its dishes', async () => {
    const breakfastOnly: TServing = {
      ...ALWAYS_SERVED,
      times: [{ name: 'Breakfast', from: '07:00', to: '11:00' }],
    };
    const { combo } = await addCombo(await addDish(breakfastOnly), lunch);

    await assertDishAvailable(testDb.db, branchId, combo.id, saturday('13:00'));
    await expect(
      assertDishAvailable(testDb.db, branchId, combo.id, saturday('08:00')),
    ).rejects.toMatchObject({ code: 'dish.not_served_now' });
  });
});
