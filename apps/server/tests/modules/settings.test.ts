import {
  DEFAULT_BILLING_RULES,
  DEFAULT_CUSTOMER_POINTS,
  DEFAULT_LEAVE_RULES,
  DEFAULT_NUMBERING,
  DEFAULT_TAX_SETUP,
  SETTING_KEYS,
  type IPairingCode,
  type ISetting,
  type ISettings,
  type ISignInResponse,
} from '@savora/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { setEventEmitter } from '../../src/lib/events';
import { getPeriodKey, takeNextNumber } from '../../src/lib/numbering';
import { runInTransaction } from '../../src/lib/transaction';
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
let cashierToken: string;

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
  expect(response.ok).toBe(true);

  return (await response.json()) as T;
}

async function signIn(username: string, password: string): Promise<string> {
  const session = await json<ISignInResponse>(
    await call('POST', '/auth/password', { body: { username, password } }),
  );

  return session.token;
}

async function save(
  key: string,
  value: unknown,
  version: number,
  token = ownerToken,
): Promise<Response> {
  return call('PUT', `/settings/${key}`, { token, body: { value, version } });
}

async function getAll(token = ownerToken): Promise<ISettings> {
  return json<ISettings>(await call('GET', '/settings', { token }));
}

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);

  await createStaff(testDb.db, {
    branchId,
    permissions: ['settings.manage', 'device.manage'],
    account: { username: 'boss', password: 'boss-password-1' },
  });
  await createStaff(testDb.db, {
    branchId,
    permissions: ['bill.create'],
    account: { username: 'till', password: 'till-password-1' },
  });
  ownerToken = await signIn('boss', 'boss-password-1');
  cashierToken = await signIn('till', 'till-password-1');
});

afterEach(() => {
  setEventEmitter(() => {});
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('reading settings', () => {
  it('shows every setting with its default and version 0 before anyone saves', async () => {
    const settings = await getAll();

    expect(Object.keys(settings).sort()).toEqual([...SETTING_KEYS].sort());
    expect(settings['tax.setup']).toEqual({
      key: 'tax.setup',
      value: DEFAULT_TAX_SETUP,
      version: 0,
      scope: 'default',
    });
    expect(settings.numbering.value).toEqual(DEFAULT_NUMBERING);
  });

  it('lets anyone signed in read, and refuses a request with no sign-in', async () => {
    const cashier = await call('GET', '/settings', { token: cashierToken });
    const nobody = await call('GET', '/settings');

    expect(cashier.status).toBe(200);
    expect(nobody.status).toBe(401);
  });
});

describe('saving a setting', () => {
  it('stops a person at once when settings.manage is taken from their role', async () => {
    const manager = await createStaff(testDb.db, {
      branchId,
      permissions: ['settings.manage', 'role.manage'],
      account: { username: 'mgr', password: 'mgr-password-1' },
    });
    const token = await signIn('mgr', 'mgr-password-1');

    expect((await save('discount.limits', {}, 0, token)).status).toBe(200);

    await testDb.db.rolePermission.deleteMany({
      where: { roleId: manager.roleId, permission: 'settings.manage' },
    });

    // Same token, one request later
    expect((await save('discount.limits', {}, 1, token)).status).toBe(403);
  });

  it('saves with version 0, counts up, and shows the saved value', async () => {
    const taxSetup = { ...DEFAULT_TAX_SETUP, priceMode: 'inclusive' };

    const first = await json<ISetting>(await save('tax.setup', taxSetup, 0));
    const second = await json<ISetting>(
      await save('tax.setup', { ...taxSetup, roundOff: 'none' }, 1),
    );

    expect(first).toMatchObject({ version: 1, scope: 'branch' });
    expect(second.version).toBe(2);
    expect((await getAll())['tax.setup']).toMatchObject({
      value: { ...taxSetup, roundOff: 'none' },
      version: 2,
      scope: 'branch',
    });
  });

  it('refuses a person without settings.manage', async () => {
    const response = await save(
      'network.localUrl',
      'http://192.168.1.5:3000',
      0,
      cashierToken,
    );

    expect(response.status).toBe(403);
    expect((await getAll())['network.localUrl'].version).toBe(0);
  });

  it('answers 404 for a setting nobody knows, and 400 for a wrong value', async () => {
    const unknown = await save('made.up', 'x', 0);
    const wrong = await save(
      'numbering',
      {
        ...DEFAULT_NUMBERING,
        bill: { ...DEFAULT_NUMBERING.bill, prefix: 'ABCD', digits: 6 },
      },
      0,
    );
    const notUrl = await save('network.tunnelUrl', 'javascript:alert(1)', 0);

    expect(unknown.status).toBe(404);
    expect((await readErrorBody(unknown)).error.code).toBe('setting.unknown');
    // 17 characters would fail at the till, so it is refused before it is saved
    expect(wrong.status).toBe(400);
    expect(notUrl.status).toBe(400);
  });

  it('answers 409 with the current value when the version is old, and writes nothing', async () => {
    await json(await save('network.localUrl', 'http://10.0.0.2:3000', 0));
    await json(await save('network.localUrl', 'http://10.0.0.3:3000', 1));

    const stale = await save('network.localUrl', 'http://10.0.0.9:3000', 1);
    const body = await readErrorBody(stale);

    expect(stale.status).toBe(409);
    expect(body.error.code).toBe('setting.changed_elsewhere');
    expect(body.error.details).toMatchObject({
      value: 'http://10.0.0.3:3000',
      version: 2,
    });
    expect((await getAll())['network.localUrl'].value).toBe(
      'http://10.0.0.3:3000',
    );
  });

  it('refuses a first save that sends a version other than 0', async () => {
    const response = await save('billing.rules', DEFAULT_BILLING_RULES, 5);

    expect(response.status).toBe(409);
  });

  it('lets only one of two saves at the same moment win', async () => {
    const results = await Promise.all([
      save('leave.rules', { ...DEFAULT_LEAVE_RULES, allowHalfDays: false }, 0),
      save(
        'leave.rules',
        { ...DEFAULT_LEAVE_RULES, carryForwardMaxDays: 5 },
        0,
      ),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await getAll())['leave.rules'].version).toBe(1);
  });

  it('writes an audit row and a setting.changed event, and sends it after the save', async () => {
    const sent: string[] = [];
    setEventEmitter((_branch, event) => sent.push(event.type));

    await json(
      await save(
        'customer.points',
        { ...DEFAULT_CUSTOMER_POINTS, enabled: true },
        0,
      ),
    );

    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { branchId, action: 'setting.save', entity: 'setting' },
      orderBy: { createdAt: 'desc' },
    });
    const event = await testDb.db.event.findFirstOrThrow({
      where: { branchId, type: 'setting.changed' },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(audit.after ?? '{}')).toMatchObject({
      key: 'customer.points',
      version: 1,
    });
    expect(JSON.parse(event.payload)).toMatchObject({
      key: 'customer.points',
      version: 1,
    });
    expect(sent).toEqual(['setting.changed']);
  });

  it('sends nothing and writes nothing when the save is refused', async () => {
    const sent: string[] = [];
    setEventEmitter((_branch, event) => sent.push(event.type));
    const before = await testDb.db.event.count({ where: { branchId } });

    await save('numbering', { nonsense: true }, 0);

    expect(sent).toEqual([]);
    expect(await testDb.db.event.count({ where: { branchId } })).toBe(before);
  });
});

describe('branches and business defaults', () => {
  it("keeps one branch's settings out of another branch", async () => {
    const otherBranchId = await createBranch(testDb.db);
    await createStaff(testDb.db, {
      branchId: otherBranchId,
      permissions: ['settings.manage'],
      account: { username: 'other', password: 'other-password-1' },
    });
    const otherToken = await signIn('other', 'other-password-1');

    await json(
      await save('network.tunnelUrl', 'https://a.example.com', 0, ownerToken),
    );

    const settings = await getAll(otherToken);

    expect(settings['network.tunnelUrl']).toMatchObject({
      value: '',
      version: 0,
      scope: 'default',
    });
  });

  it('shows a business default as version 0, and the first branch save leaves it alone', async () => {
    const otherBranchId = await createBranch(testDb.db);

    await testDb.db.setting.create({
      data: {
        branchId: null,
        key: 'network.localUrl',
        value: JSON.stringify('http://192.168.0.2:3000'),
      },
    });
    await createStaff(testDb.db, {
      branchId: otherBranchId,
      permissions: ['settings.manage'],
      account: { username: 'third', password: 'third-password-1' },
    });
    const token = await signIn('third', 'third-password-1');

    const shown = (await getAll(token))['network.localUrl'];
    const saved = await json<ISetting>(
      await save('network.localUrl', 'http://192.168.0.7:3000', 0, token),
    );
    const businessRow = await testDb.db.setting.findFirstOrThrow({
      where: { branchId: null, key: 'network.localUrl' },
    });

    expect(shown).toMatchObject({
      value: 'http://192.168.0.2:3000',
      version: 0,
      scope: 'business',
    });
    expect(saved).toMatchObject({ version: 1, scope: 'branch' });
    expect(JSON.parse(businessRow.value)).toBe('http://192.168.0.2:3000');
  });

  it('falls back to the default when a stored value no longer fits its schema', async () => {
    await testDb.db.setting.create({
      data: { branchId, key: 'billing.rules', value: '{"broken":' },
    });

    const shown = (await getAll())['billing.rules'];

    expect(shown.scope).toBe('branch');
    expect(shown.value).toEqual(DEFAULT_BILLING_RULES);
  });
});

describe('the address that phones are sent to', () => {
  it('puts a saved tunnel address into the pairing QR', async () => {
    await json(
      await save('network.tunnelUrl', 'https://savora.example.com', 1),
    );

    const code = await json<IPairingCode>(
      await call('POST', '/devices/pairing-code', { token: ownerToken }),
    );

    expect(JSON.parse(code.qr)).toMatchObject({
      tunnelUrl: 'https://savora.example.com',
    });
  });
});

describe('settings that need more than settings.manage', () => {
  it('keeps the discount limits for a person who may also manage roles', async () => {
    const manager = await save('discount.limits', {}, 0);
    const error = await readErrorBody(manager);

    expect(manager.status).toBe(403);
    expect(error.error.code).toBe('auth.forbidden');

    await createStaff(testDb.db, {
      branchId,
      permissions: ['settings.manage', 'role.manage'],
      account: { username: 'owner2', password: 'owner2-password-1' },
    });

    const version = (await getAll())['discount.limits'].version;
    const owner = await save(
      'discount.limits',
      {},
      version,
      await signIn('owner2', 'owner2-password-1'),
    );

    expect(owner.status).toBe(200);
  });
});

// Security review, 29 Dec 2026: each role sees only the settings its screens need
describe('who sees which setting', () => {
  it("shows every role's discount limits only to the owner, and each other person their own role's", async () => {
    const owner = await createStaff(testDb.db, {
      branchId,
      permissions: ['settings.manage', 'role.manage'],
      account: { username: 'limits-owner', password: 'limits-owner-pw-1' },
    });
    const cashier = await createStaff(testDb.db, {
      branchId,
      permissions: ['bill.create', 'bill.discount'],
      account: { username: 'limits-till', password: 'limits-till-pw-1' },
    });
    const ownerSession = await signIn('limits-owner', 'limits-owner-pw-1');
    const limits = {
      [cashier.roleId]: { maxPercentBp: 1000, maxFlatPaise: 5000 },
      [owner.roleId]: { maxPercentBp: 10000, maxFlatPaise: null },
    };
    const version = (await getAll(ownerSession))['discount.limits'].version;

    expect(
      (await save('discount.limits', limits, version, ownerSession)).status,
    ).toBe(200);

    const seenByOwner = (await getAll(ownerSession))['discount.limits'];
    const seenByCashier = (
      await getAll(await signIn('limits-till', 'limits-till-pw-1'))
    )['discount.limits'];
    // A manager may change settings but not roles: they see no other role's limit either
    const seenByManager = (await getAll())['discount.limits'];

    expect(seenByOwner.value).toEqual(limits);
    expect(seenByCashier.value).toEqual({
      [cashier.roleId]: limits[cashier.roleId],
    });
    expect(seenByCashier.version).toBe(seenByOwner.version);
    expect(seenByManager.value).toEqual({});
  });

  it('shows the network addresses only to people who manage settings or devices', async () => {
    const tunnel = 'https://shop.example.com';
    const version = (await getAll())['network.tunnelUrl'].version;

    expect((await save('network.tunnelUrl', tunnel, version)).status).toBe(200);

    const seenByManager = await getAll();
    const seenByCashier = await getAll(cashierToken);

    expect(seenByManager['network.tunnelUrl']).toMatchObject({
      value: tunnel,
    });
    expect(seenByManager['network.tunnelUrl'].hidden).toBeUndefined();

    for (const key of ['network.tunnelUrl', 'network.localUrl'] as const) {
      expect(seenByCashier[key]).toMatchObject({ value: '', hidden: true });
    }
  });

  it('sends no value in the live event for those settings, and the full value for the rest', async () => {
    const sent: { type: string; payload: unknown }[] = [];

    setEventEmitter((_branch, event) => sent.push(event));

    const settings = await getAll();

    await save(
      'network.localUrl',
      'https://192.168.1.9',
      settings['network.localUrl'].version,
    );
    await save('numbering', DEFAULT_NUMBERING, settings.numbering.version);

    expect(sent.map((event) => event.payload)).toEqual([
      { key: 'network.localUrl', version: expect.any(Number) },
      {
        key: 'numbering',
        value: DEFAULT_NUMBERING,
        version: expect.any(Number),
      },
    ]);

    // The saved event row is what devices could ever be sent: it holds no address either
    const row = await testDb.db.event.findFirst({
      where: { type: 'setting.changed' },
      orderBy: { seq: 'desc' },
      skip: 1,
    });

    expect(row?.payload).not.toContain('192.168.1.9');
  });
});

describe('changing the yearly restart of bill numbers', () => {
  const never = {
    ...DEFAULT_NUMBERING,
    bill: { ...DEFAULT_NUMBERING.bill, restart: 'never' as const },
  };

  async function newBranchToken(name: string): Promise<[string, string]> {
    const id = await createBranch(testDb.db);

    await createStaff(testDb.db, {
      branchId: id,
      permissions: ['settings.manage'],
      account: { username: name, password: `${name}-password-1` },
    });

    return [id, await signIn(name, `${name}-password-1`)];
  }

  it('is allowed while no bill has a number', async () => {
    const [, token] = await newBranchToken('fresh');

    expect((await save('numbering', never, 0, token)).status).toBe(200);
  });

  it('is refused once a bill has a number, so no number is repeated', async () => {
    const [id, token] = await newBranchToken('busy');

    await runInTransaction(testDb.db, (tx) =>
      takeNextNumber(tx, {
        branchId: id,
        series: 'bill',
        periodKey: getPeriodKey('financial_year', new Date()),
      }),
    );

    const refused = await save('numbering', never, 0, token);
    const sameRestart = await save(
      'numbering',
      {
        ...DEFAULT_NUMBERING,
        bill: { ...DEFAULT_NUMBERING.bill, prefix: 'MN' },
      },
      0,
      token,
    );

    expect(refused.status).toBe(409);
    expect((await readErrorBody(refused)).error.code).toBe(
      'setting.numbering_locked',
    );
    // A prefix change keeps the same series, so it is fine
    expect(sameRestart.status).toBe(200);
  });
});
