import {
  DEFAULT_ROLES,
  DEFAULT_NUMBERING,
  SETUP_CODE_HEADER,
  type IBusiness,
  type ISetting,
  type ISetupStatus,
  type ISignInResponse,
  type ITaxRate,
} from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { verifySecret } from '../../src/lib/passwords';
import { createStaff } from '../helpers/seed';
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

async function call(
  method: string,
  path: string,
  options: { code?: string | null; token?: string; body?: unknown } = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const code = options.code === undefined ? TEST_SETUP_CODE : options.code;

  if (code) headers[SETUP_CODE_HEADER] = code;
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

const restaurant = {
  business: {
    name: 'Mane Nanna Hotel',
    nameOnBills: null,
    gstin: '29ABCDE1234F1Z5',
  },
  branch: {
    name: 'Main branch',
    address: '12 Temple Road',
    city: 'Mysuru',
    state: 'Karnataka',
    pinCode: '570001',
    phone: '9876543210',
    email: null,
    fssaiNo: '12345678901234',
    upiId: null,
  },
  branchCode: 'MNH',
};
const tax = {
  tax: {
    gstScheme: 'regular',
    priceMode: 'exclusive',
    roundOff: 'nearest_rupee',
  },
};
const people = {
  owner: {
    name: 'Ravi',
    phone: '9876500000',
    username: 'ravi',
    password: 'ravi-password-1',
    pin: '1111',
  },
  staff: [
    { name: 'Asha', roleKey: 'cashier', pin: '1234' },
    { name: 'Kumar', roleKey: 'cook', pin: '5678' },
  ],
};

const putStep = (step: string, body: unknown, code?: string | null) =>
  call('PUT', `/setup/steps/${step}`, { body, code });

async function saveAllSteps(): Promise<void> {
  await json(await putStep('restaurant', restaurant));
  await json(await putStep('tax', tax));
  await json(await putStep('people', people));
}

describe('who may run setup', () => {
  it('shows the status to everyone, with no code', async () => {
    const status = await json<ISetupStatus>(
      await call('GET', '/setup/status', { code: null }),
    );

    expect(status).toEqual({
      done: false,
      steps: { restaurant: false, tax: false, people: false, menu: false },
    });
  });

  it('refuses a save with no code or a wrong code, and writes nothing', async () => {
    const none = await putStep('restaurant', restaurant, null);
    const wrong = await putStep('restaurant', restaurant, 'WRONG123');

    expect(none.status).toBe(403);
    expect((await readErrorBody(none)).error.code).toBe('setup.code_invalid');
    expect(wrong.status).toBe(403);
    expect(await testDb.db.business.count()).toBe(0);
  });

  it('takes the code in any letter case, with spaces', async () => {
    const response = await putStep('restaurant', restaurant, 'setup 234');

    expect(response.status).toBe(200);
  });

  it('refuses everything when the server started with setup already finished', async () => {
    const closed = await startTestServer(createTestApp(testDb.db, null));

    try {
      const response = await fetch(`${closed.baseUrl}/api/v1/setup/steps/tax`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          [SETUP_CODE_HEADER]: TEST_SETUP_CODE,
        },
        body: JSON.stringify(tax),
      });

      expect(response.status).toBe(403);
    } finally {
      await closed.close();
    }
  });
});

describe('the restaurant step', () => {
  it('makes the business and the main branch, and starts bill numbers with the branch code', async () => {
    const status = await json<ISetupStatus>(
      await putStep('restaurant', restaurant),
    );
    const branch = await testDb.db.branch.findFirstOrThrow();
    const numbering = await testDb.db.setting.findFirstOrThrow({
      where: { branchId: branch.id, key: 'numbering' },
    });

    expect(status.steps).toEqual({
      restaurant: true,
      tax: false,
      people: false,
      menu: false,
    });
    expect(branch).toMatchObject({ code: 'MNH', isMain: true, city: 'Mysuru' });
    expect(JSON.parse(numbering.value)).toEqual({
      ...DEFAULT_NUMBERING,
      bill: { ...DEFAULT_NUMBERING.bill, prefix: 'MNH' },
    });
  });

  it('can be saved again: one business, one branch, the new details', async () => {
    await json(await putStep('restaurant', restaurant));
    await json(
      await putStep('restaurant', {
        ...restaurant,
        business: { ...restaurant.business, name: 'Mane Nanna Hotels' },
        branchCode: 'MNHL',
      }),
    );

    const business = await testDb.db.business.findMany();
    const branches = await testDb.db.branch.findMany();
    const numbering = await testDb.db.setting.findFirstOrThrow({
      where: { key: 'numbering' },
    });

    expect(business).toHaveLength(1);
    expect(business[0]?.name).toBe('Mane Nanna Hotels');
    expect(branches).toHaveLength(1);
    expect(branches[0]?.code).toBe('MNHL');
    expect(JSON.parse(numbering.value).bill.prefix).toBe('MNHL');
  });

  it('keeps a prefix the owner chose themselves', async () => {
    await json(await putStep('restaurant', restaurant));

    const branch = await testDb.db.branch.findFirstOrThrow();

    await testDb.db.setting.update({
      where: { branchId_key: { branchId: branch.id, key: 'numbering' } },
      data: {
        value: JSON.stringify({
          ...DEFAULT_NUMBERING,
          bill: { ...DEFAULT_NUMBERING.bill, prefix: 'OWN' },
        }),
      },
    });
    await json(
      await putStep('restaurant', { ...restaurant, branchCode: 'NEW' }),
    );

    const numbering = await testDb.db.setting.findFirstOrThrow({
      where: { key: 'numbering' },
    });

    expect(JSON.parse(numbering.value).bill.prefix).toBe('OWN');
  });

  it('refuses a wrong GSTIN, PIN code or branch code', async () => {
    for (const change of [
      { business: { ...restaurant.business, gstin: '123' } },
      { branch: { ...restaurant.branch, pinCode: '57' } },
      { branchCode: 'too long code' },
    ]) {
      const response = await putStep('restaurant', {
        ...restaurant,
        ...change,
      });

      expect(response.status, JSON.stringify(change)).toBe(400);
    }
    expect(await testDb.db.business.count()).toBe(0);
  });

  it('answers 400 for a step that does not exist', async () => {
    expect((await putStep('printers', {})).status).toBe(400);
  });
});

describe('the tax step', () => {
  it('needs the restaurant first', async () => {
    const response = await putStep('tax', tax);

    expect(response.status).toBe(409);
    expect((await readErrorBody(response)).error.code).toBe(
      'setup.restaurant_first',
    );
  });

  it('saves the tax setup and a first GST 5% rate', async () => {
    await json(await putStep('restaurant', restaurant));
    await json(await putStep('tax', tax));

    const setting = await testDb.db.setting.findFirstOrThrow({
      where: { key: 'tax.setup' },
    });
    const rates = await testDb.db.taxRate.findMany();

    expect(JSON.parse(setting.value)).toEqual(tax.tax);
    expect(rates.map(({ name, rateBp }) => ({ name, rateBp }))).toEqual([
      { name: 'GST 5%', rateBp: 500 },
    ]);
  });

  it('makes a 0% rate for a restaurant without GST, and adds GST 5% when it changes its mind', async () => {
    await json(await putStep('restaurant', restaurant));
    await json(
      await putStep('tax', { tax: { ...tax.tax, gstScheme: 'composition' } }),
    );

    expect(
      (await testDb.db.taxRate.findMany()).map((rate) => rate.rateBp),
    ).toEqual([0]);

    await json(await putStep('tax', tax));

    expect(
      (await testDb.db.taxRate.findMany({ orderBy: { rateBp: 'asc' } })).map(
        (rate) => rate.rateBp,
      ),
    ).toEqual([0, 500]);
  });
});

describe('the people step', () => {
  it('needs the restaurant first', async () => {
    expect((await putStep('people', people)).status).toBe(409);
  });

  it('makes the six default roles with their permissions', async () => {
    await json(await putStep('restaurant', restaurant));
    await json(await putStep('people', people));

    for (const role of DEFAULT_ROLES) {
      const saved = await testDb.db.role.findUniqueOrThrow({
        where: { name: role.name },
        include: { permissions: true },
      });

      expect(saved.permissions.map((row) => row.permission).sort()).toEqual(
        [...role.permissions].sort(),
      );
    }
  });

  it('makes an owner who signs in with the password, and staff with PINs', async () => {
    await json(await putStep('restaurant', restaurant));
    await json(await putStep('people', people));

    const session = await json<ISignInResponse>(
      await call('POST', '/auth/password', {
        code: null,
        body: { username: 'ravi', password: 'ravi-password-1' },
      }),
    );
    const staff = await testDb.db.staff.findMany({
      where: { deletedAt: null },
      include: { role: true },
    });

    expect(session.staff.roleName).toBe('Owner');
    expect(session.permissions).toContain('settings.manage');
    expect(
      staff.map((person) => [person.name, person.role.name]).sort(),
    ).toEqual([
      ['Asha', 'Cashier'],
      ['Kumar', 'Cook'],
      ['Ravi', 'Owner'],
    ]);
    // The PIN is stored as a hash that only the real PIN opens, never the PIN itself
    const asha = staff.find((person) => person.name === 'Asha');

    expect(asha?.pinHash).not.toBe('1234');
    expect(await verifySecret('1234', asha?.pinHash ?? '')).toBe(true);
    expect(await verifySecret('4321', asha?.pinHash ?? '')).toBe(false);
  });

  it('can be saved again: the staff list is the new list, the owner is the same person', async () => {
    await json(await putStep('restaurant', restaurant));
    await json(await putStep('people', people));

    const before = await testDb.db.staff.findFirstOrThrow({
      where: { role: { name: 'Owner' } },
    });

    await json(
      await putStep('people', {
        owner: { ...people.owner, name: 'Ravi K', password: 'new-password-22' },
        staff: [{ name: 'Meena', roleKey: 'captain', pin: '2468' }],
      }),
    );

    const active = await testDb.db.staff.findMany({
      where: { deletedAt: null },
    });
    const owner = active.find((person) => person.id === before.id);
    const codes = (await testDb.db.staff.findMany()).map((p) => p.staffCode);

    expect(active.map((person) => person.name).sort()).toEqual([
      'Meena',
      'Ravi K',
    ]);
    expect(owner?.name).toBe('Ravi K');
    expect(new Set(codes).size).toBe(codes.length);
    expect(
      (
        await call('POST', '/auth/password', {
          code: null,
          body: { username: 'ravi', password: 'new-password-22' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await call('POST', '/auth/password', {
          code: null,
          body: { username: 'ravi', password: 'ravi-password-1' },
        })
      ).status,
    ).toBe(401);
  });

  it('keeps the same person, with the same id, when saved again with them still on the list', async () => {
    await json(await putStep('restaurant', restaurant));
    await json(await putStep('people', people));

    const before = await testDb.db.staff.findMany({
      where: { name: { in: ['Asha', 'Kumar'] } },
    });

    await json(
      await putStep('people', {
        ...people,
        staff: [
          { name: 'Asha', roleKey: 'cashier', pin: '9999' },
          { name: 'Meena', roleKey: 'captain', pin: '2468' },
        ],
      }),
    );

    const active = await testDb.db.staff.findMany({
      where: { deletedAt: null, role: { name: { not: 'Owner' } } },
    });
    const asha = active.find((person) => person.name === 'Asha');
    const oldAsha = before.find((person) => person.name === 'Asha');
    const oldKumar = before.find((person) => person.name === 'Kumar');

    expect(active.map((person) => person.name).sort()).toEqual([
      'Asha',
      'Meena',
    ]);
    expect(asha?.id).toBe(oldAsha?.id);
    expect(await verifySecret('9999', asha?.pinHash ?? '')).toBe(true);
    expect(
      (await testDb.db.staff.findUniqueOrThrow({ where: { id: oldKumar!.id } }))
        .deletedAt,
    ).not.toBeNull();
  });

  it('refuses a username that another person already has', async () => {
    await json(await putStep('restaurant', restaurant));

    const branch = await testDb.db.branch.findFirstOrThrow();

    await createStaff(testDb.db, {
      branchId: branch.id,
      permissions: ['bill.create'],
      account: { username: 'ravi', password: 'someone-else-1' },
    });

    expect((await putStep('people', people)).status).toBe(409);
  });

  it('refuses a short password, a bad PIN, a second owner and too many staff', async () => {
    await json(await putStep('restaurant', restaurant));

    const bad = [
      { owner: { ...people.owner, password: 'short' } },
      { owner: { ...people.owner, pin: '12' } },
      { owner: { ...people.owner, username: 'Ravi K' } },
      { staff: [{ name: 'X', roleKey: 'owner', pin: '1234' }] },
      {
        staff: Array.from({ length: 51 }, (_, index) => ({
          name: `P${index}`,
          roleKey: 'helper',
          pin: '1234',
        })),
      },
    ];

    for (const change of bad) {
      const response = await putStep('people', { ...people, ...change });

      expect(response.status, JSON.stringify(change).slice(0, 80)).toBe(400);
    }
  });
});

describe('finishing setup', () => {
  it('refuses until the restaurant, the tax and the owner are saved, and says which are missing', async () => {
    await json(await putStep('restaurant', restaurant));

    const response = await call('POST', '/setup/finish');
    const body = await readErrorBody(response);

    expect(response.status).toBe(409);
    expect(body.error.code).toBe('setup.not_ready');
    expect(body.error.details).toEqual({ missing: ['tax', 'people'] });
    expect((await getStatus()).done).toBe(false);
  });

  it('refuses on an empty database', async () => {
    expect((await call('POST', '/setup/finish')).status).toBe(409);
  });

  it('finishes, and from then on every setup route answers 409, even with the right code', async () => {
    await saveAllSteps();

    const finished = await json<ISetupStatus>(
      await call('POST', '/setup/finish'),
    );

    expect(finished).toEqual({
      done: true,
      steps: { restaurant: true, tax: true, people: true, menu: false },
    });

    for (const [method, path, body] of [
      ['PUT', '/setup/steps/restaurant', restaurant],
      ['PUT', '/setup/steps/tax', tax],
      ['PUT', '/setup/steps/people', people],
      ['POST', '/setup/finish', undefined],
    ] as const) {
      for (const code of [TEST_SETUP_CODE, 'WRONG123', null]) {
        const response = await call(method, path, { body, code });

        expect(response.status, `${method} ${path}`).toBe(409);
        expect((await readErrorBody(response)).error.code).toBe('setup.done');
      }
    }

    expect((await getStatus()).done).toBe(true);
  });

  it('leaves a working restaurant: business, tax rates, numbering and owner sign-in', async () => {
    await saveAllSteps();
    await json(await call('POST', '/setup/finish'));

    const session = await json<ISignInResponse>(
      await call('POST', '/auth/password', {
        code: null,
        body: { username: 'ravi', password: 'ravi-password-1' },
      }),
    );
    const token = session.token;
    const business = await json<IBusiness>(
      await call('GET', '/business', { token, code: null }),
    );
    const rates = await json<ITaxRate[]>(
      await call('GET', '/tax-rates', { token, code: null }),
    );
    const numbering = await json<Record<string, ISetting>>(
      await call('GET', '/settings', { token, code: null }),
    );

    expect(business.name).toBe('Mane Nanna Hotel');
    expect(rates).toHaveLength(1);
    expect(
      (numbering.numbering?.value as typeof DEFAULT_NUMBERING).bill.prefix,
    ).toBe('MNH');
  });

  it('writes an audit row for each step and finish, with no person, and no secret in any of them', async () => {
    await saveAllSteps();
    await json(await call('POST', '/setup/finish'));

    const rows = await testDb.db.auditLog.findMany({
      where: { action: { startsWith: 'setup.' } },
    });

    expect(rows.map((row) => row.action).sort()).toEqual([
      'setup.finish',
      'setup.people',
      'setup.restaurant',
      'setup.tax',
    ]);
    expect(rows.every((row) => row.userId === null)).toBe(true);

    const text = JSON.stringify(rows);

    expect(text).not.toContain('ravi-password-1');
    expect(text).not.toContain('Hash');
  });
});

async function getStatus(): Promise<ISetupStatus> {
  return json<ISetupStatus>(await call('GET', '/setup/status', { code: null }));
}
