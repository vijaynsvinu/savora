import {
  ALWAYS_SERVED,
  newId,
  type ICategory,
  type IItemAvailability,
  type IMenuCatalogue,
  type IMenuItemDetail,
  type ISignInResponse,
} from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  assertDishAvailable,
  turnBackOnDueDishes,
} from '../../src/modules/menu/availability.service';
import { startAvailabilityJob } from '../../src/modules/menu/availabilityJob';
import { createBranch, createStaff } from '../helpers/seed';
import {
  createTestApp,
  startTestServer,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;
let branchA: string;
let branchB: string;
let ownerToken: string;
let cookToken: string;
let cookBToken: string;
let viewerToken: string;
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

let codeNumber = 0;

async function addItem(): Promise<IMenuItemDetail> {
  codeNumber += 1;

  return json<IMenuItemDetail>(
    await call('POST', '/menu-items', {
      token: ownerToken,
      body: {
        id: newId(),
        categoryId,
        code: `A${codeNumber}`,
        name: `Dish ${codeNumber}`,
        description: null,
        foodType: 'veg',
        taxRateId,
        stationId,
        serving: ALWAYS_SERVED,
        variants: [
          { id: newId(), name: 'Regular', pricePaise: 10000, isDefault: true },
        ],
        translations: [],
      },
    }),
  );
}

function switchOff(
  itemId: string,
  until: string | undefined,
  token = cookToken,
): Promise<Response> {
  return call('PUT', `/menu-items/${itemId}/availability`, {
    token,
    body: { isAvailable: false, until },
  });
}

function catalogueFor(token: string) {
  return call('GET', '/menu/catalogue?orderType=table', { token }).then(
    (response) => json<IMenuCatalogue>(response),
  );
}

async function eventsOf(branchId: string) {
  return testDb.db.event.findMany({
    where: { branchId, type: 'dish.availability' },
    orderBy: { seq: 'asc' },
  });
}

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchA = await createBranch(testDb.db);

  const mine = await testDb.db.branch.findUniqueOrThrow({
    where: { id: branchA },
  });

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
    permissions: ['menu.view', 'menu.manage', 'dish.availability'],
    account: { username: 'boss', password: 'boss-password-1' },
  });
  await createStaff(testDb.db, {
    branchId: branchA,
    permissions: ['menu.view', 'dish.availability'],
    account: { username: 'cook', password: 'cook-password-1' },
  });
  await createStaff(testDb.db, {
    branchId: branchB,
    permissions: ['menu.view', 'dish.availability'],
    account: { username: 'cookb', password: 'cookb-password-1' },
  });
  await createStaff(testDb.db, {
    branchId: branchA,
    permissions: ['menu.view'],
    account: { username: 'viewer', password: 'viewer-password-1' },
  });
  ownerToken = await signIn('boss', 'boss-password-1');
  cookToken = await signIn('cook', 'cook-password-1');
  cookBToken = await signIn('cookb', 'cookb-password-1');
  viewerToken = await signIn('viewer', 'viewer-password-1');
  categoryId = (
    await json<ICategory>(
      await call('POST', '/categories', {
        token: ownerToken,
        body: {
          id: newId(),
          parentId: null,
          name: 'Mains',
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

describe('who may switch a dish', () => {
  it('needs a sign-in, menu.view to read and dish.availability to change', async () => {
    const item = await addItem();

    expect((await call('GET', '/menu/availability')).status).toBe(401);
    expect(
      (await call('GET', '/menu/availability', { token: viewerToken })).status,
    ).toBe(200);
    expect((await switchOff(item.id, 'one_hour', viewerToken)).status).toBe(
      403,
    );
    expect(
      (
        await call('POST', '/menu/availability/turn-all-on', {
          token: viewerToken,
        })
      ).status,
    ).toBe(403);
  });

  it('refuses a body that makes no sense, and a dish that does not exist', async () => {
    const item = await addItem();
    const on = await call('PUT', `/menu-items/${item.id}/availability`, {
      token: cookToken,
      body: { isAvailable: true, until: 'one_hour' },
    });
    const badUntil = await switchOff(item.id, 'next_week');
    const missing = await switchOff(newId(), 'one_hour');

    expect(on.status).toBe(400);
    expect(badUntil.status).toBe(400);
    expect(missing.status).toBe(404);
  });
});

describe('switching a dish off', () => {
  it('for one hour sets unavailableUntil an hour ahead', async () => {
    const item = await addItem();
    const before = Date.now();
    const answer = await json<IItemAvailability>(
      await switchOff(item.id, 'one_hour'),
    );
    const until = new Date(answer.unavailableUntil ?? '').getTime();

    expect(answer.isAvailable).toBe(false);
    expect(until).toBeGreaterThanOrEqual(before + 3_600_000);
    expect(until).toBeLessThanOrEqual(Date.now() + 3_600_000);
  });

  it('for the rest of today ends at the next midnight in India', async () => {
    const item = await addItem();
    const answer = await json<IItemAvailability>(
      await switchOff(item.id, 'end_of_day'),
    );
    const until = new Date(answer.unavailableUntil ?? '');

    // India midnight is 18:30 UTC
    expect(until.getUTCHours()).toBe(18);
    expect(until.getUTCMinutes()).toBe(30);
    expect(until.getTime()).toBeGreaterThan(Date.now());
    expect(until.getTime() - Date.now()).toBeLessThanOrEqual(86_400_000);
  });

  it('until turned on, or with no choice, has no end time', async () => {
    const a = await addItem();
    const b = await addItem();
    const first = await json<IItemAvailability>(
      await switchOff(a.id, 'until_turned_on'),
    );
    const second = await json<IItemAvailability>(
      await switchOff(b.id, undefined),
    );

    expect(first).toMatchObject({ isAvailable: false, unavailableUntil: null });
    expect(second).toMatchObject({
      isAvailable: false,
      unavailableUntil: null,
    });
  });

  it('turns back on, lists only what is off, and writes an audit row and an event each time', async () => {
    const item = await addItem();
    const eventsBefore = (await eventsOf(branchA)).length;

    await switchOff(item.id, 'until_turned_on');

    const listed = await json<IItemAvailability[]>(
      await call('GET', '/menu/availability', { token: viewerToken }),
    );

    expect(listed.map((row) => row.itemId)).toContain(item.id);

    const on = await json<IItemAvailability>(
      await call('PUT', `/menu-items/${item.id}/availability`, {
        token: cookToken,
        body: { isAvailable: true },
      }),
    );
    const after = await json<IItemAvailability[]>(
      await call('GET', '/menu/availability', { token: viewerToken }),
    );
    const events = await eventsOf(branchA);
    const audits = await testDb.db.auditLog.findMany({
      where: { entity: 'branch_item', entityId: item.id },
      orderBy: { id: 'asc' },
    });

    expect(on).toMatchObject({ isAvailable: true, unavailableUntil: null });
    expect(after.map((row) => row.itemId)).not.toContain(item.id);
    expect(events.length - eventsBefore).toBe(2);
    expect(JSON.parse(events[events.length - 1]?.payload ?? '{}')).toEqual({
      itemId: item.id,
      isAvailable: true,
      unavailableUntil: null,
    });
    expect(audits.map((row) => row.action)).toEqual([
      'dish.turn_off',
      'dish.turn_on',
    ]);
  });

  it('is per branch: sold out in one branch stays on in the other', async () => {
    const item = await addItem();

    await switchOff(item.id, 'until_turned_on');

    const here = await catalogueFor(cookToken);
    const there = await catalogueFor(cookBToken);

    expect(here.items.find((row) => row.id === item.id)?.isAvailable).toBe(
      false,
    );
    expect(there.items.find((row) => row.id === item.id)?.isAvailable).toBe(
      true,
    );
    expect(
      (await eventsOf(branchB)).some((row) => row.entityId === item.id),
    ).toBe(false);
  });

  it('shows up grey in the catalogue (not left out), and the last change wins', async () => {
    const item = await addItem();

    await switchOff(item.id, 'one_hour');
    await switchOff(item.id, 'until_turned_on');

    const row = (await catalogueFor(cookToken)).items.find(
      (candidate) => candidate.id === item.id,
    );

    expect(row).toMatchObject({ isAvailable: false, unavailableUntil: null });
  });

  it('keeps a dish hidden in the branch out of the catalogue while its switch is saved', async () => {
    const item = await addItem();

    await switchOff(item.id, 'until_turned_on');
    await testDb.db.branchItem.update({
      where: { branchId_itemId: { branchId: branchA, itemId: item.id } },
      data: { isHidden: true },
    });

    const row = (await catalogueFor(cookToken)).items.find(
      (candidate) => candidate.id === item.id,
    );

    expect(row).toBeUndefined();
  });
});

describe('turn all back on', () => {
  it('clears every switch of the branch and leaves the other branch alone', async () => {
    const a = await addItem();
    const b = await addItem();

    await switchOff(a.id, 'one_hour');
    await switchOff(b.id, 'until_turned_on');
    await switchOff(a.id, 'until_turned_on', cookBToken);

    const cleared = await json<IItemAvailability[]>(
      await call('POST', '/menu/availability/turn-all-on', {
        token: cookToken,
      }),
    );
    const here = await json<IItemAvailability[]>(
      await call('GET', '/menu/availability', { token: cookToken }),
    );
    const there = await json<IItemAvailability[]>(
      await call('GET', '/menu/availability', { token: cookBToken }),
    );

    expect(cleared.map((row) => row.itemId)).toEqual(
      expect.arrayContaining([a.id, b.id]),
    );
    expect(cleared.every((row) => row.isAvailable)).toBe(true);
    expect(here).toEqual([]);
    expect(there.map((row) => row.itemId)).toEqual([a.id]);
  });
});

describe('back on by itself', () => {
  it('the job turns dishes back on after their time and sends the event', async () => {
    const due = await addItem();
    const later = await addItem();
    const forever = await addItem();

    await switchOff(due.id, 'one_hour');
    await switchOff(later.id, 'end_of_day');
    await switchOff(forever.id, 'until_turned_on');

    const eventsBefore = (await eventsOf(branchA)).length;
    // Two hours from now: the hour is over, the rest of the day is not necessarily
    const twoHoursOn = new Date(Date.now() + 2 * 3_600_000);
    const count = await turnBackOnDueDishes(testDb.db, twoHoursOn);
    const rows = await testDb.db.branchItem.findMany({
      where: { branchId: branchA, itemId: { in: [due.id, forever.id] } },
    });
    const dueRow = rows.find((row) => row.itemId === due.id);
    const foreverRow = rows.find((row) => row.itemId === forever.id);
    const events = await eventsOf(branchA);
    const last = events[events.length - 1];

    expect(count).toBeGreaterThanOrEqual(1);
    expect(dueRow).toMatchObject({ isAvailable: true, unavailableUntil: null });
    expect(foreverRow?.isAvailable).toBe(false);
    expect(events.length).toBeGreaterThan(eventsBefore);
    expect(
      events.some(
        (row) =>
          row.entityId === due.id &&
          JSON.parse(row.payload).isAvailable === true,
      ),
    ).toBe(true);
    expect(last?.type).toBe('dish.availability');
    expect(
      (
        await testDb.db.auditLog.findFirst({
          where: { entityId: due.id, action: 'dish.turn_on_by_clock' },
        })
      )?.userId,
    ).toBeNull();
  });

  it('counts a dish whose time has passed as on in the catalogue before the job runs', async () => {
    const item = await addItem();

    await switchOff(item.id, 'one_hour');
    await testDb.db.branchItem.update({
      where: { branchId_itemId: { branchId: branchA, itemId: item.id } },
      data: { unavailableUntil: new Date(Date.now() - 1000) },
    });

    const row = (await catalogueFor(cookToken)).items.find(
      (candidate) => candidate.id === item.id,
    );
    const listed = await json<IItemAvailability[]>(
      await call('GET', '/menu/availability', { token: cookToken }),
    );

    expect(row?.isAvailable).toBe(true);
    expect(listed.map((entry) => entry.itemId)).not.toContain(item.id);
  });

  it('the timer runs the check on its own clock and survives a failing check', async () => {
    const item = await addItem();

    await switchOff(item.id, 'one_hour');

    let calls = 0;
    const stop = startAvailabilityJob(testDb.db, {
      intervalMs: 10,
      now: () => {
        calls += 1;

        // The first check fails, the next ones run two hours ahead
        if (calls === 1) throw new Error('clock broke');

        return new Date(Date.now() + 2 * 3_600_000);
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 400));
    stop();

    const row = await testDb.db.branchItem.findUniqueOrThrow({
      where: { branchId_itemId: { branchId: branchA, itemId: item.id } },
    });

    expect(calls).toBeGreaterThan(1);
    expect(row.isAvailable).toBe(true);
  });
});

describe('edge cases of the switch and the job', () => {
  it('turning on a dish that is already on writes nothing and sends nothing', async () => {
    const item = await addItem();
    const events = (await eventsOf(branchA)).length;
    const answer = await json<IItemAvailability>(
      await call('PUT', `/menu-items/${item.id}/availability`, {
        token: cookToken,
        body: { isAvailable: true },
      }),
    );

    expect(answer).toMatchObject({ isAvailable: true, unavailableUntil: null });
    expect((await eventsOf(branchA)).length).toBe(events);
    expect(
      await testDb.db.branchItem.count({
        where: { branchId: branchA, itemId: item.id },
      }),
    ).toBe(0);
  });

  it('the job goes on to the next dish when one fails, and counts only the dishes that came back', async () => {
    const first = await addItem();
    const second = await addItem();

    await switchOff(first.id, 'one_hour');
    await switchOff(second.id, 'one_hour');

    // The first transaction fails (as a locked or full disk would make it)
    const spy = vi
      .spyOn(testDb.db, '$transaction')
      .mockImplementationOnce(() => Promise.reject(new Error('disk full')));
    const count = await turnBackOnDueDishes(
      testDb.db,
      new Date(Date.now() + 2 * 3_600_000),
    );
    const tried = spy.mock.calls.length;

    spy.mockRestore();

    // Dish ids sort by creation, so the failure hit the earliest due dish and the last one is after it
    const last = await testDb.db.branchItem.findUniqueOrThrow({
      where: { branchId_itemId: { branchId: branchA, itemId: second.id } },
    });

    // The failed dish is not counted, and the dishes after it still came back
    expect(tried).toBeGreaterThanOrEqual(2);
    expect(count).toBe(tried - 1);
    expect(last.isAvailable).toBe(true);
  });
});

describe('adding a sold-out dish to a bill', () => {
  it('is refused with 409 dish.unavailable, and allowed again once it is on', async () => {
    const item = await addItem();

    await assertDishAvailable(testDb.db, branchA, item.id);
    await switchOff(item.id, 'until_turned_on');

    await expect(
      assertDishAvailable(testDb.db, branchA, item.id),
    ).rejects.toMatchObject({ statusCode: 409, code: 'dish.unavailable' });
    // The other branch still sells it
    await assertDishAvailable(testDb.db, branchB, item.id);
    // An hour switch whose time has passed no longer blocks
    await switchOff(item.id, 'one_hour');
    await expect(
      assertDishAvailable(
        testDb.db,
        branchA,
        item.id,
        new Date(Date.now() + 2 * 3_600_000),
      ),
    ).resolves.toBeUndefined();
    await call('PUT', `/menu-items/${item.id}/availability`, {
      token: cookToken,
      body: { isAvailable: true },
    });
    await assertDishAvailable(testDb.db, branchA, item.id);
  });
});

describe('the error', () => {
  it('carries the stable code the clients translate, and the dish', async () => {
    const item = await addItem();

    await switchOff(item.id, 'until_turned_on');

    const error = await assertDishAvailable(testDb.db, branchA, item.id).catch(
      (caught: unknown) => caught,
    );

    expect(error).toMatchObject({
      statusCode: 409,
      code: 'dish.unavailable',
      details: { itemId: item.id },
    });
  });
});
