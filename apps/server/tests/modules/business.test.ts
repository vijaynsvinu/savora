import {
  getBusinessDate,
  getFinancialYear,
  type IBusiness,
  type ISignInResponse,
  type ITaxRate,
  type INumberingPreview,
  newId,
} from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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

const businessBody = {
  name: 'Mane Nanna Hotel',
  nameOnBills: 'Mane Nanna',
  gstin: '29ABCDE1234F1Z5',
};

const branchBody = {
  name: 'Main branch',
  address: '12 Temple Road',
  city: 'Mysuru',
  state: 'Karnataka',
  pinCode: '570001',
  phone: '9876543210',
  email: 'hello@example.com',
  fssaiNo: '12345678901234',
  upiId: 'manenanna@okicici',
};

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);

  await createStaff(testDb.db, {
    branchId,
    permissions: ['settings.manage'],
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

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('the business', () => {
  it('shows the business with the branch of the person who asked, to anyone signed in', async () => {
    const business = await json<IBusiness>(
      await call('GET', '/business', { token: cashierToken }),
    );
    const nobody = await call('GET', '/business');

    expect(business).toMatchObject({
      name: 'Test Hotel',
      nameOnBills: null,
      gstin: null,
      branch: { id: branchId, name: 'Main' },
    });
    expect(nobody.status).toBe(401);
  });

  it('saves the details, and shows them again', async () => {
    const saved = await json<IBusiness>(
      await call('PUT', '/business', { token: ownerToken, body: businessBody }),
    );
    const again = await json<IBusiness>(
      await call('GET', '/business', { token: cashierToken }),
    );

    expect(saved).toMatchObject(businessBody);
    expect(again).toMatchObject(businessBody);
  });

  it('refuses a wrong GSTIN, an empty name and a person without settings.manage', async () => {
    const badGstin = await call('PUT', '/business', {
      token: ownerToken,
      body: { ...businessBody, gstin: '123' },
    });
    const noName = await call('PUT', '/business', {
      token: ownerToken,
      body: { ...businessBody, name: '   ' },
    });
    const cashier = await call('PUT', '/business', {
      token: cashierToken,
      body: businessBody,
    });

    expect(badGstin.status).toBe(400);
    expect(noName.status).toBe(400);
    expect(cashier.status).toBe(403);
  });

  it('can clear the name on bills and the GSTIN with null', async () => {
    const saved = await json<IBusiness>(
      await call('PUT', '/business', {
        token: ownerToken,
        body: { name: 'Mane Nanna Hotel', nameOnBills: null, gstin: null },
      }),
    );

    expect(saved).toMatchObject({ nameOnBills: null, gstin: null });
  });

  it('writes an audit row with the before and after, and a business.changed event', async () => {
    await json(
      await call('PUT', '/business', { token: ownerToken, body: businessBody }),
    );

    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { branchId, action: 'business.save' },
      orderBy: { createdAt: 'desc' },
    });
    const event = await testDb.db.event.findFirstOrThrow({
      where: { branchId, type: 'business.changed' },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(audit.before ?? '{}')).toMatchObject({ gstin: null });
    expect(JSON.parse(audit.after ?? '{}')).toMatchObject({
      gstin: '29ABCDE1234F1Z5',
    });
    expect(JSON.parse(event.payload)).toEqual({ kind: 'business' });
  });
});

describe('the branch', () => {
  it('saves the branch details', async () => {
    const saved = await call('PUT', `/branches/${branchId}`, {
      token: ownerToken,
      body: branchBody,
    });
    const business = await json<IBusiness>(
      await call('GET', '/business', { token: cashierToken }),
    );

    expect(saved.status).toBe(200);
    expect(business.branch).toMatchObject(branchBody);
  });

  it('answers 404 for another branch, as if it did not exist', async () => {
    const otherBranchId = await createBranch(testDb.db);

    const response = await call('PUT', `/branches/${otherBranchId}`, {
      token: ownerToken,
      body: branchBody,
    });
    const untouched = await testDb.db.branch.findUniqueOrThrow({
      where: { id: otherBranchId },
    });

    expect(response.status).toBe(404);
    expect(untouched.city).toBeNull();
  });

  it('refuses a bad PIN code, phone, email, FSSAI number and UPI id', async () => {
    const bad: Record<string, unknown>[] = [
      { pinCode: '57000' },
      { phone: '12345' },
      { email: 'not-an-email' },
      { fssaiNo: '123' },
      { upiId: 'no-at-sign' },
    ];

    for (const change of bad) {
      const response = await call('PUT', `/branches/${branchId}`, {
        token: ownerToken,
        body: { ...branchBody, ...change },
      });

      expect(response.status, JSON.stringify(change)).toBe(400);
    }
  });

  it('allows an empty email, FSSAI number and UPI id', async () => {
    const response = await call('PUT', `/branches/${branchId}`, {
      token: ownerToken,
      body: { ...branchBody, email: null, fssaiNo: null, upiId: null },
    });

    expect(response.status).toBe(200);
  });

  it('refuses a person without settings.manage, and a branch id that is not an id', async () => {
    const cashier = await call('PUT', `/branches/${branchId}`, {
      token: cashierToken,
      body: branchBody,
    });
    const nonsense = await call('PUT', '/branches/not-an-id', {
      token: ownerToken,
      body: branchBody,
    });

    expect(cashier.status).toBe(403);
    expect(nonsense.status).toBe(400);
  });

  it('writes an audit row and a business.changed event', async () => {
    await json(
      await call('PUT', `/branches/${branchId}`, {
        token: ownerToken,
        body: { ...branchBody, city: 'Hubballi' },
      }),
    );

    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { branchId, action: 'branch.save' },
      orderBy: { createdAt: 'desc' },
    });
    const event = await testDb.db.event.findFirstOrThrow({
      where: { branchId, type: 'business.changed', entity: 'branch' },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(audit.after ?? '{}')).toMatchObject({ city: 'Hubballi' });
    expect(JSON.parse(event.payload)).toEqual({ kind: 'branch' });
  });
});

describe('the GST rates', () => {
  const gst5 = { id: newId(), name: 'GST 5%', rateBp: 500 };
  const gst18 = { id: newId(), name: 'GST 18%', rateBp: 1800 };

  it('saves the whole list, and anyone signed in can read it', async () => {
    const saved = await json<ITaxRate[]>(
      await call('PUT', '/tax-rates', {
        token: ownerToken,
        body: { rates: [gst5, gst18] },
      }),
    );
    const read = await json<ITaxRate[]>(
      await call('GET', '/tax-rates', { token: cashierToken }),
    );

    expect(saved).toHaveLength(2);
    expect(read).toEqual(expect.arrayContaining([gst5, gst18]));
  });

  it('removes a rate that is left out, keeps it in the database as deleted, and can bring it back', async () => {
    await json(
      await call('PUT', '/tax-rates', {
        token: ownerToken,
        body: { rates: [gst5] },
      }),
    );

    const row = await testDb.db.taxRate.findUniqueOrThrow({
      where: { id: gst18.id },
    });
    const listed = await json<ITaxRate[]>(
      await call('GET', '/tax-rates', { token: ownerToken }),
    );

    expect(row.deletedAt).not.toBeNull();
    expect(listed.map((rate) => rate.id)).toEqual([gst5.id]);

    const back = await json<ITaxRate[]>(
      await call('PUT', '/tax-rates', {
        token: ownerToken,
        body: { rates: [gst5, { ...gst18, name: 'GST 18% (AC)' }] },
      }),
    );

    expect(back.find((rate) => rate.id === gst18.id)?.name).toBe(
      'GST 18% (AC)',
    );
  });

  it('refuses a rate above 28%, a negative rate, repeated ids and repeated names', async () => {
    const attempts = [
      [{ ...gst5, rateBp: 2801 }],
      [{ ...gst5, rateBp: -1 }],
      [gst5, { ...gst18, id: gst5.id }],
      [gst5, { ...gst18, name: 'gst 5%' }],
      [{ ...gst5, name: '' }],
      [],
    ];

    for (const rates of attempts) {
      const response = await call('PUT', '/tax-rates', {
        token: ownerToken,
        body: { rates },
      });

      expect(response.status, JSON.stringify(rates)).toBe(400);
    }
  });

  it('refuses more than 20 rates and a person without settings.manage', async () => {
    const many = Array.from({ length: 21 }, (_, index) => ({
      id: newId(),
      name: `Rate ${index}`,
      rateBp: index * 10,
    }));

    const tooMany = await call('PUT', '/tax-rates', {
      token: ownerToken,
      body: { rates: many },
    });
    const cashier = await call('PUT', '/tax-rates', {
      token: cashierToken,
      body: { rates: [gst5] },
    });

    expect(tooMany.status).toBe(400);
    expect(cashier.status).toBe(403);
  });

  it('writes nothing when a save is refused', async () => {
    const before = await testDb.db.auditLog.count({
      where: { branchId, action: 'tax_rates.save' },
    });

    await call('PUT', '/tax-rates', {
      token: ownerToken,
      body: { rates: [{ ...gst5, rateBp: 9999 }] },
    });

    expect(
      await testDb.db.auditLog.count({
        where: { branchId, action: 'tax_rates.save' },
      }),
    ).toBe(before);
  });

  it('writes an audit row with the list before and after, and a business.changed event', async () => {
    await json(
      await call('PUT', '/tax-rates', {
        token: ownerToken,
        body: { rates: [gst5] },
      }),
    );

    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { branchId, action: 'tax_rates.save' },
      orderBy: { createdAt: 'desc' },
    });
    const event = await testDb.db.event.findFirstOrThrow({
      where: { branchId, type: 'business.changed', entity: 'tax_rates' },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(audit.before ?? '[]')).toHaveLength(2);
    expect(JSON.parse(audit.after ?? '[]')).toHaveLength(1);
    expect(JSON.parse(event.payload)).toEqual({ kind: 'tax_rates' });
  });
});

describe('the numbering preview', () => {
  async function preview(token = ownerToken): Promise<INumberingPreview> {
    return json<INumberingPreview>(
      await call('GET', '/numbering/preview', { token }),
    );
  }

  const now = new Date();
  const shortYear = getFinancialYear(getBusinessDate(now)).slice(2);

  it('shows the first numbers with the defaults', async () => {
    const shown = await preview();

    expect(shown).toEqual({
      nextBillNo: `${shortYear}/00001`,
      nextKotNo: 'K-1',
    });
  });

  it('counts up as numbers are used, without using one itself', async () => {
    const bill = {
      branchId,
      series: 'bill',
      periodKey: getPeriodKey('financial_year', now),
    } as const;
    const kot = {
      branchId,
      series: 'kot',
      periodKey: getPeriodKey('day', now),
    } as const;

    await runInTransaction(testDb.db, async (tx) => {
      await takeNextNumber(tx, bill);
      await takeNextNumber(tx, bill);
      await takeNextNumber(tx, kot);
    });

    expect(await preview()).toEqual({
      nextBillNo: `${shortYear}/00003`,
      nextKotNo: 'K-2',
    });
    expect(await preview()).toEqual(await preview());
  });

  it('follows the saved numbering setting', async () => {
    await json(
      await call('PUT', '/settings/numbering', {
        token: ownerToken,
        body: {
          version: 0,
          value: {
            bill: {
              prefix: 'MN',
              yearPart: 'financial_year',
              digits: 6,
              restart: 'financial_year',
            },
            kot: { prefix: '', restart: 'shift' },
          },
        },
      }),
    );

    expect(await preview()).toEqual({
      nextBillNo: `MN/${shortYear}/000003`,
      nextKotNo: '1',
    });
  });

  it('is for people with settings.manage only, and needs a sign-in', async () => {
    const cashier = await call('GET', '/numbering/preview', {
      token: cashierToken,
    });
    const nobody = await call('GET', '/numbering/preview');

    expect(cashier.status).toBe(403);
    expect((await readErrorBody(cashier)).error.code).toBe('auth.forbidden');
    expect(nobody.status).toBe(401);
  });
});
