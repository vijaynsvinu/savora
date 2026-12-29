import {
  DEVICE_TOKEN_HEADER,
  SETUP_CODE_HEADER,
  type ISetupStatus,
  type IBusiness,
  type IDevice,
  type IJoinDeviceResponse,
  type INumberingPreview,
  type IPairingCode,
  type IPinPadPerson,
  type ISetting,
  type ISignInResponse,
  type ITaxRate,
  newId,
} from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createTestApp,
  readErrorBody,
  startTestServer,
  TEST_SETUP_CODE,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

/**
 * One whole walk through the server, the way the owner and a new phone would use it:
 * the real app on a real port, a real database, and only HTTP calls (no service calls).
 */

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;

async function call(
  method: string,
  path: string,
  options: { token?: string; device?: string; body?: unknown } = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.device) headers[DEVICE_TOKEN_HEADER] = options.device;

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

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db, TEST_SETUP_CODE));
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('the server, start to finish', () => {
  it('sets up the restaurant and brings a new phone in', async () => {
    // 0. First-run setup, with the code the server printed: restaurant, tax, owner and staff
    const setup = async (method: string, path: string, body?: unknown) =>
      json<ISetupStatus>(
        await fetch(`${server.baseUrl}/api/v1${path}`, {
          method,
          headers: {
            'Content-Type': 'application/json',
            [SETUP_CODE_HEADER]: TEST_SETUP_CODE,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );

    await setup('PUT', '/setup/steps/restaurant', {
      business: { name: 'Mane Nanna Hotel', nameOnBills: null, gstin: null },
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
    });
    await setup('PUT', '/setup/steps/tax', {
      tax: {
        gstScheme: 'regular',
        priceMode: 'exclusive',
        roundOff: 'nearest_rupee',
      },
    });
    await setup('PUT', '/setup/steps/people', {
      owner: {
        name: 'Ravi',
        phone: null,
        username: 'owner',
        password: 'owner-password-1',
        pin: '1111',
      },
      staff: [{ name: 'Asha', roleKey: 'cashier', pin: '4321' }],
    });

    const finished = await setup('POST', '/setup/finish');

    expect(finished.done).toBe(true);

    // 1. The owner signs in with the password
    const owner = await json<ISignInResponse>(
      await call('POST', '/auth/password', {
        body: { username: 'owner', password: 'owner-password-1' },
      }),
    );
    const token = owner.token;

    branchId = owner.staff.branchId;

    // 2. A setting is saved, and read back with its next version. Setup saved the first one
    const saved = await json<ISetting>(
      await call('PUT', '/settings/discount.limits', {
        token,
        body: {
          version: 1,
          value: {},
        },
      }),
    );
    const settings = await json<Record<string, ISetting>>(
      await call('GET', '/settings', { token }),
    );

    expect(saved.version).toBe(2);
    expect(settings['discount.limits']?.version).toBe(2);

    // 3. The business, the branch and the GST rates
    await json(
      await call('PUT', '/business', {
        token,
        body: {
          name: 'Mane Nanna Hotel',
          nameOnBills: 'Mane Nanna',
          gstin: '29ABCDE1234F1Z5',
        },
      }),
    );
    await json(
      await call('PUT', `/branches/${branchId}`, {
        token,
        body: {
          name: 'Main branch',
          address: '12 Temple Road',
          city: 'Mysuru',
          state: 'Karnataka',
          pinCode: '570001',
          phone: '9876543210',
          email: null,
          fssaiNo: '12345678901234',
          upiId: 'manenanna@okicici',
        },
      }),
    );

    const rates = await json<ITaxRate[]>(
      await call('PUT', '/tax-rates', {
        token,
        body: {
          rates: [
            { id: newId(), name: 'GST 5%', rateBp: 500 },
            { id: newId(), name: 'GST 18%', rateBp: 1800 },
          ],
        },
      }),
    );
    const business = await json<IBusiness>(
      await call('GET', '/business', { token }),
    );

    expect(rates).toHaveLength(2);
    expect(business).toMatchObject({
      name: 'Mane Nanna Hotel',
      gstin: '29ABCDE1234F1Z5',
      branch: { city: 'Mysuru', pinCode: '570001' },
    });

    // 4. The numbering preview shows the first bill and KOT numbers
    const preview = await json<INumberingPreview>(
      await call('GET', '/numbering/preview', { token }),
    );

    expect(preview.nextBillNo).toMatch(/\/00001$/);
    expect(preview.nextKotNo).toBe('K-1');

    // 5. A new phone asks to join with a pairing code, and waits
    const pairing = await json<IPairingCode>(
      await call('POST', '/devices/pairing-code', { token }),
    );
    const joined = await json<IJoinDeviceResponse>(
      await call('POST', '/devices/join', {
        body: {
          code: pairing.code,
          name: 'Asha phone',
          platform: 'android',
          kind: 'captain',
        },
      }),
    );
    const waiting = await call('GET', '/auth/pin-pad', {
      device: joined.secret,
    });

    expect(waiting.status).toBe(403);
    expect((await readErrorBody(waiting)).error.code).toBe(
      'device.not_approved',
    );

    // 6. The owner approves it as a captain phone, and the cashier signs in with a PIN
    const approved = await json<IDevice>(
      await call('POST', `/devices/${joined.deviceId}/approve`, {
        token,
        body: { kind: 'captain' },
      }),
    );
    const pad = await json<IPinPadPerson[]>(
      await call('GET', '/auth/pin-pad', { device: joined.secret }),
    );
    const staffId = pad.find((person) => person.name === 'Asha')!.id;
    const cashier = await json<ISignInResponse>(
      await call('POST', '/auth/pin', {
        device: joined.secret,
        body: { staffId, pin: '4321' },
      }),
    );
    // A PIN sign-in works only together with the device it was made on
    const readByCashier = await call('GET', '/business', {
      token: cashier.token,
      device: joined.secret,
    });
    const tokenAlone = await call('GET', '/business', { token: cashier.token });
    const writeByCashier = await call('PUT', '/tax-rates', {
      token: cashier.token,
      device: joined.secret,
      body: { rates: [{ id: newId(), name: 'GST 12%', rateBp: 1200 }] },
    });

    expect(approved.status).toBe('approved');
    expect(pad.map((person) => person.id)).toContain(staffId);
    expect(readByCashier.status).toBe(200);
    expect(tokenAlone.status).toBe(401);
    expect(writeByCashier.status).toBe(403);

    // 7. The owner blocks the phone: even its signed-in token stops working
    await json(
      await call('POST', `/devices/${joined.deviceId}/block`, { token }),
    );

    const afterBlock = await call('GET', '/auth/me', {
      token: cashier.token,
      device: joined.secret,
    });
    const pinAfterBlock = await call('POST', '/auth/pin', {
      device: joined.secret,
      body: { staffId, pin: '4321' },
    });

    expect(afterBlock.status).toBe(403);
    expect(pinAfterBlock.status).toBe(403);

    // 8. Every step left a record
    const actions = (
      await testDb.db.auditLog.findMany({ where: { branchId } })
    ).map((row) => row.action);

    expect(actions).toEqual(
      expect.arrayContaining([
        'setting.save',
        'business.save',
        'branch.save',
        'tax_rates.save',
        'device.approve',
        'device.block',
      ]),
    );
  });
});
