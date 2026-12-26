import { request } from 'node:http';

import {
  DEVICE_TOKEN_HEADER,
  SETUP_CODE_HEADER,
  type IDeviceSelf,
  type ISetupFinishResponse,
  type ISetupLocalCode,
  type ISetupQr,
} from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createInternalApp } from '../../src/internalApp';
import { people, restaurant, tax } from '../helpers/setupBodies';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  TEST_FINGERPRINT,
  TEST_SERVER_ID,
  TEST_SETUP_CODE,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let shop: ITestServer;
let internal: ITestServer;
let lanAddress: string | null;

function startInternal(setupCode: string | null): Promise<ITestServer> {
  return startTestServer(
    createInternalApp({
      db: testDb.db,
      version: 'test',
      setupCode,
      server: {
        serverId: TEST_SERVER_ID,
        certFingerprint: TEST_FINGERPRINT,
        httpsPort: 3443,
        detectAddress: async () => lanAddress,
      },
    }),
  );
}

beforeEach(async () => {
  lanAddress = '192.168.1.20';
  testDb = await createTestDb();
  shop = await startTestServer(createTestApp(testDb.db, TEST_SETUP_CODE));
  internal = await startInternal(TEST_SETUP_CODE);
});

afterEach(async () => {
  await shop.close();
  await internal.close();
  await testDb.cleanup();
});

const headers = {
  'Content-Type': 'application/json',
  [SETUP_CODE_HEADER]: TEST_SETUP_CODE,
};

async function saveRequiredSteps(): Promise<void> {
  for (const [step, body] of Object.entries({ restaurant, tax, people })) {
    const response = await fetch(`${shop.baseUrl}/api/v1/setup/steps/${step}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body),
    });

    expect(response.status, await response.clone().text()).toBe(200);
  }
}

/** Finishes setup. With no body, it sends no Content-Type either. */
function finish(body?: unknown): Promise<Response> {
  return fetch(`${shop.baseUrl}/api/v1/setup/finish`, {
    method: 'POST',
    headers:
      body === undefined ? { [SETUP_CODE_HEADER]: TEST_SETUP_CODE } : headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const getInternal = (path: string) =>
  fetch(`${internal.baseUrl}/api/v1${path}`);

/** fetch will not send another Host, so this asks the way a rebound web page would. */
function getWithHost(path: string, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const sent = request(
      `${internal.baseUrl}/api/v1${path}`,
      { headers: { host } },
      (response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      },
    );

    sent.once('error', reject);
    sent.end();
  });
}

const counter = { name: 'Front PC', platform: 'desktop', kind: 'counter' };

describe('the setup code on the internal port', () => {
  it('is given to this computer while setup is open', async () => {
    const response = await getInternal('/setup/local-code');

    expect(response.headers.get('cache-control')).toBe('no-store');
    expect((await response.json()) as ISetupLocalCode).toEqual({
      code: TEST_SETUP_CODE,
    });
  });

  it('comes with the address and fingerprint for the QR, before any step', async () => {
    const response = await getInternal('/setup/qr');

    expect(response.status).toBe(200);
    expect((await response.json()) as ISetupQr).toEqual({
      localUrl: 'https://192.168.1.20:3443',
      serverId: TEST_SERVER_ID,
      certFingerprint: TEST_FINGERPRINT,
      setupCode: TEST_SETUP_CODE,
    });
  });

  it('says null for the address when there is none', async () => {
    lanAddress = null;

    const qr = (await (await getInternal('/setup/qr')).json()) as ISetupQr;

    expect(qr.localUrl).toBeNull();
  });

  it('is never served to the shop network or the tunnel, even with the code', async () => {
    for (const path of ['/setup/local-code', '/setup/qr']) {
      const response = await fetch(`${shop.baseUrl}/api/v1${path}`, {
        headers,
      });

      expect(response.status, path).toBe(404);
    }
  });

  it('is refused to a web page that points its own name at this computer', async () => {
    for (const path of ['/setup/local-code', '/setup/qr']) {
      expect(await getWithHost(path, 'evil.example:3002')).toBe(403);
      expect(await getWithHost(path, 'localhost:3002')).toBe(200);
    }
  });

  it('is gone as soon as setup is finished', async () => {
    await saveRequiredSteps();
    await finish();

    for (const path of ['/setup/local-code', '/setup/qr']) {
      const response = await getInternal(path);

      expect(response.status, path).toBe(409);
      expect((await readErrorBody(response)).error.code).toBe('setup.done');
    }
  });

  it('is not given when the server started with setup finished', async () => {
    const closed = await startInternal(null);

    try {
      const response = await fetch(`${closed.baseUrl}/api/v1/setup/local-code`);

      expect(response.status).toBe(409);
    } finally {
      await closed.close();
    }
  });
});

describe('the device that finishes setup', () => {
  beforeEach(saveRequiredSteps);

  it('is paired and approved as the owner, and its token works at once', async () => {
    const answer = (await (
      await finish({ device: counter })
    ).json()) as ISetupFinishResponse;
    const me = (await (
      await fetch(`${shop.baseUrl}/api/v1/devices/me`, {
        headers: { [DEVICE_TOKEN_HEADER]: answer.deviceToken! },
      })
    ).json()) as IDeviceSelf;

    expect(answer.done).toBe(true);
    expect(me).toMatchObject({ ...counter, status: 'approved' });
    expect(me.startsInFocus).toBe(false);
  });

  it('records the owner as who approved it, and never writes the token down', async () => {
    const answer = (await (
      await finish({ device: { ...counter, kind: 'owner' } })
    ).json()) as ISetupFinishResponse;
    const row = await testDb.db.auditLog.findFirstOrThrow({
      where: { action: 'device.approve' },
    });
    const owner = await testDb.db.userAccount.findFirstOrThrow();
    const written = JSON.stringify([
      await testDb.db.auditLog.findMany(),
      await testDb.db.event.findMany(),
    ]);

    expect(row.userId).toBe(owner.staffId);
    expect(written).not.toContain(answer.deviceToken);
  });

  it('is not made when none is sent', async () => {
    for (const body of [undefined, {}]) {
      await testDb.db.business.updateMany({ data: { setupDoneAt: null } });

      const answer = (await (await finish(body)).json()) as object;

      expect(answer).not.toHaveProperty('deviceToken');
    }
    expect(await testDb.db.device.count()).toBe(0);
  });

  it('is not dropped in silence by a mistyped request, which leaves setup open', async () => {
    const misspelt = await finish({ devices: counter });
    const notJson = await fetch(`${shop.baseUrl}/api/v1/setup/finish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
        [SETUP_CODE_HEADER]: TEST_SETUP_CODE,
      },
      body: JSON.stringify({ device: counter }),
    });

    expect(misspelt.status).toBe(400);
    expect(notJson.status).toBe(400);
    expect((await finish({ device: counter })).status).toBe(200);
  });

  it('cannot be a kitchen screen or another kind', async () => {
    const response = await finish({ device: { ...counter, kind: 'kitchen' } });

    expect(response.status).toBe(400);
    expect(await testDb.db.device.count()).toBe(0);
  });

  it('is made once when two finishes arrive together', async () => {
    const [first, second] = await Promise.all([
      finish({ device: counter }),
      finish({ device: counter }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(await testDb.db.device.count()).toBe(1);
  });
});

describe('a finish that is refused', () => {
  it('pairs no device', async () => {
    const response = await finish({ device: counter });

    expect(response.status).toBe(409);
    expect((await readErrorBody(response)).error.code).toBe('setup.not_ready');
    expect(await testDb.db.device.count()).toBe(0);
  });
});
