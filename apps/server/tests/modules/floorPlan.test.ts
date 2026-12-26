import {
  DEVICE_TOKEN_HEADER,
  newId,
  type IFloorPlan,
  type IPlanArea,
  type IPlanTable,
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
let owner: Record<string, string>;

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

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  owner = await signIn(['table.manage', 'settings.manage']);
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

function table(label: string, changes: Partial<IPlanTable> = {}): IPlanTable {
  return {
    id: newId(),
    label,
    seats: 4,
    shape: 'square',
    x: 20,
    y: 20,
    width: 140,
    height: 110,
    ...changes,
  };
}

function area(name: string, tables: IPlanTable[] = []): IPlanArea {
  return { id: newId(), name, sortOrder: 0, tables };
}

const getPlan = async (headers = owner): Promise<IFloorPlan> =>
  (await (
    await fetch(`${server.baseUrl}/api/v1/floor-plan`, { headers })
  ).json()) as IFloorPlan;

const put = (plan: unknown, headers = owner): Promise<Response> =>
  fetch(`${server.baseUrl}/api/v1/floor-plan`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(plan),
  });

async function save(plan: IFloorPlan): Promise<IFloorPlan> {
  const response = await put(plan);

  expect(response.status, await response.clone().text()).toBe(200);

  return (await response.json()) as IFloorPlan;
}

async function readError(response: Response): Promise<string> {
  return (await readErrorBody(response)).error.code;
}

/** Guests at a table, as billing will mark them. */
const seat = (id: string) =>
  testDb.db.diningTable.update({
    where: { id },
    data: { status: 'eating', currentOrderId: newId() },
  });

/** One hall with two tables, saved. */
async function saveHall(): Promise<IFloorPlan> {
  return save({
    version: 0,
    areas: [area('Main hall', [table('T1'), table('T2', { x: 200 })])],
  });
}

describe('the floor plan editor', () => {
  it('starts empty, and takes a first save', async () => {
    expect(await getPlan()).toEqual({ version: 0, areas: [] });

    const saved = await saveHall();

    expect(saved.version).toBe(1);
    expect(saved.areas[0]?.tables.map((row) => row.label)).toEqual([
      'T1',
      'T2',
    ]);
    expect(await getPlan()).toEqual(saved);
  });

  it('adds, moves, reshapes and removes tables, and areas, in one save', async () => {
    const first = await saveHall();
    const [t1, t2] = first.areas[0]!.tables as [IPlanTable, IPlanTable];
    const garden = area('Garden', [{ ...t1, x: 500, shape: 'long', seats: 8 }]);

    garden.sortOrder = 1;

    const saved = await save({
      version: first.version,
      areas: [{ ...first.areas[0]!, name: 'Hall', tables: [] }, garden],
    });

    expect(saved.areas.map((row) => [row.name, row.tables.length])).toEqual([
      ['Hall', 0],
      ['Garden', 1],
    ]);
    expect(saved.areas[1]?.tables[0]).toEqual({
      ...t1,
      x: 500,
      shape: 'long',
      seats: 8,
      width: 210,
      height: 110,
    });
    expect(
      await testDb.db.diningTable.findUniqueOrThrow({ where: { id: t2.id } }),
    ).toMatchObject({ deletedAt: expect.any(Date) });

    const removed = await save({ version: saved.version, areas: [] });

    expect(removed.areas).toEqual([]);
    expect(
      await testDb.db.diningArea.count({ where: { deletedAt: null } }),
    ).toBe(0);
  });

  it('brings a removed table back when it is sent again', async () => {
    const first = await saveHall();
    const empty = await save({ version: 1, areas: [] });
    const again = await save({ ...first, version: empty.version });

    expect(again.areas).toEqual(first.areas);
    expect(await testDb.db.diningTable.count()).toBe(2);
  });

  it('lets two tables swap names', async () => {
    const first = await saveHall();
    const hall = first.areas[0]!;
    const [t1, t2] = hall.tables as [IPlanTable, IPlanTable];
    const saved = await save({
      ...first,
      areas: [
        {
          ...hall,
          tables: [
            { ...t1, label: 'T2' },
            { ...t2, label: 'T1' },
          ],
        },
      ],
    });

    expect(saved.areas[0]?.tables.map((row) => row.label)).toEqual([
      'T2',
      'T1',
    ]);
  });

  it('sets the size from the shape, whatever is sent', async () => {
    const saved = await save({
      version: 0,
      areas: [
        area('Hall', [table('R1', { shape: 'round', width: 900, height: 1 })]),
      ],
    });

    expect(saved.areas[0]?.tables[0]).toMatchObject({
      width: 100,
      height: 100,
    });
  });

  it('refuses wrong seats, repeated names and ids, and a table off the plan', async () => {
    const same = table('T1');
    const bad: [string, IPlanArea[]][] = [
      ['no seats', [area('Hall', [table('T1', { seats: 0 })])]],
      ['13 seats', [area('Hall', [table('T1', { seats: 13 })])]],
      [
        'one name in two areas, in other letters',
        [area('Hall', [table('T1')]), area('Garden', [table('t1')])],
      ],
      [
        'one table twice',
        [area('Hall', [same, { ...same, label: 'T2', x: 300 }])],
      ],
      ['off the right', [area('Hall', [table('T1', { x: 861 })])]],
      [
        'off the bottom',
        [area('Hall', [table('T1', { shape: 'round', y: 501 })])],
      ],
    ];

    for (const [name, areas] of bad) {
      const response = await put({ version: 0, areas });

      expect(response.status, name).toBe(400);
    }
    expect(await getPlan()).toEqual({ version: 0, areas: [] });
  });

  it('does not remove a table with guests, alone or with its area, and changes nothing', async () => {
    const first = await saveHall();
    const hall = first.areas[0]!;
    const [t1, t2] = hall.tables as [IPlanTable, IPlanTable];

    await seat(t1.id);

    for (const areas of [[{ ...hall, name: 'New', tables: [t2] }], []]) {
      const response = await put({ version: first.version, areas });

      expect(response.status).toBe(409);
      expect((await readErrorBody(response)).error).toMatchObject({
        code: 'table.in_use',
        details: { tables: [{ id: t1.id, label: 'T1' }] },
      });
    }
    expect(await getPlan()).toEqual(first);
  });

  it('moves and resizes a table with guests, and keeps their order', async () => {
    const first = await saveHall();
    const hall = first.areas[0]!;
    const [t1, t2] = hall.tables as [IPlanTable, IPlanTable];
    const seated = await seat(t1.id);

    await save({
      ...first,
      areas: [{ ...hall, tables: [{ ...t1, x: 600, shape: 'long' }, t2] }],
    });

    expect(
      await testDb.db.diningTable.findUniqueOrThrow({ where: { id: t1.id } }),
    ).toMatchObject({
      x: 600,
      status: 'eating',
      currentOrderId: seated.currentOrderId,
    });
  });
});

describe('two editors at once', () => {
  it('refuses a save from an old plan, even before looking at its tables', async () => {
    const first = await saveHall();
    const [t1] = first.areas[0]!.tables as [IPlanTable];

    await save({ ...first, version: first.version });
    await seat(t1.id);

    const response = await put({ version: first.version, areas: [] });

    expect(response.status).toBe(409);
    expect(await readError(response)).toBe('layout.changed');
  });

  it('lets only one of two saves at the same moment through', async () => {
    const plan = { version: 0, areas: [area('Hall')] };
    const answers = await Promise.all([put(plan), put(plan)]);

    expect(answers.map((row) => row.status).sort()).toEqual([200, 409]);
    expect(await testDb.db.diningArea.count()).toBe(1);
  });

  it('is not made stale by guests sitting down', async () => {
    const first = await saveHall();

    await seat(first.areas[0]!.tables[0]!.id);

    expect((await put(first)).status).toBe(200);
  });
});

describe('who may use it, and what a save records', () => {
  it('lets a person who manages tables read it, not save it', async () => {
    const captain = await signIn(['table.manage']);
    const cook = await signIn(['kot.view']);

    expect((await put({ version: 0, areas: [] }, captain)).status).toBe(403);
    expect(await getPlan(captain)).toEqual({ version: 0, areas: [] });
    expect(
      (await fetch(`${server.baseUrl}/api/v1/floor-plan`, { headers: cook }))
        .status,
    ).toBe(403);
  });

  it('writes one audit row and one layout.saved event with the whole plan', async () => {
    const saved = await saveHall();
    const audit = await testDb.db.auditLog.findMany({
      where: { action: 'layout.save' },
    });
    const events = await testDb.db.event.findMany({
      where: { type: 'layout.saved' },
    });

    expect(audit).toHaveLength(1);
    expect(JSON.parse(audit[0]!.after!)).toEqual(saved);
    expect(events).toHaveLength(1);
    expect(JSON.parse(events[0]!.payload)).toEqual(saved);
  });

  it('never touches the plan of another branch', async () => {
    const otherBranch = await createBranch(testDb.db);
    const other = await signIn(
      ['table.manage', 'settings.manage'],
      otherBranch,
    );
    const theirs = area('Theirs', [table('X1')]);

    expect((await put({ version: 0, areas: [theirs] }, other)).status).toBe(
      200,
    );

    for (const areas of [
      [theirs],
      [area('Mine', [theirs.tables[0]!])],
    ] as IPlanArea[][]) {
      const response = await put({ version: 0, areas });

      expect(await readError(response)).toBe('request.id_reused');
    }
    expect(await getPlan()).toEqual({ version: 0, areas: [] });
    expect((await getPlan(other)).areas[0]?.tables[0]?.label).toBe('X1');
  });
});
