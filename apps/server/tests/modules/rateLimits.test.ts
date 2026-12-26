import { SETUP_CODE_HEADER, type TApiErrorBody } from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RATE_WINDOW_MS } from '../../src/lib/rateLimit';
import { makePairingCode } from '../../src/modules/devices/devices.service';
import { createBranch, createDevice, createStaff } from '../helpers/seed';
import {
  createTestApp,
  startTestServer,
  TEST_FINGERPRINT,
  TEST_SERVER_ID,
  TEST_SETUP_CODE,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;
let time: number;
let branchId: string;

const now = () => time;

async function start(
  options: { setupCode?: string | null; trustProxy?: string[] } = {},
) {
  server = await startTestServer(
    createTestApp(testDb.db, options.setupCode ?? null, {
      now,
      env: { TRUST_PROXY: options.trustProxy ?? [] },
    }),
  );
}

beforeEach(async () => {
  time = Date.parse('2026-12-23T10:00:00Z');
  testDb = await createTestDb();
  branchId = await createBranch(testDb.db);
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

function call(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const signInAs = (
  username: string,
  password: string,
  headers: Record<string, string> = {},
) => call('/auth/password', { username, password }, headers);

async function codeOf(response: Response): Promise<string> {
  return ((await response.json()) as TApiErrorBody).error.code;
}

describe('wrong passwords', () => {
  it('refuse the eleventh try from one address, whichever names were typed', async () => {
    await start();
    await createStaff(testDb.db, {
      branchId,
      account: { username: 'ravi', password: 'a long password' },
    });

    for (let i = 0; i < 10; i += 1) {
      expect((await signInAs(`nobody-${i}`, 'nope')).status).toBe(401);
    }

    // Even the right password is refused while the address is full
    const refused = await signInAs('ravi', 'a long password');
    const body = (await refused.json()) as TApiErrorBody;

    expect(refused.status).toBe(429);
    expect(body.error).toMatchObject({
      code: 'rate.too_many_tries',
      details: { minutes: 15 },
    });
  });

  it('refuse the sixth try for one name, the same for a real name and one that does not exist', async () => {
    await start();
    await createStaff(testDb.db, {
      branchId,
      account: { username: 'ravi', password: 'a long password' },
    });

    const answers: Array<[number, string]> = [];

    for (const name of ['ravi', 'ghost']) {
      for (let i = 0; i < 5; i += 1) await signInAs(name, 'nope');

      const sixth = await signInAs(name, 'a long password');

      answers.push([sixth.status, await codeOf(sixth)]);
    }

    expect(answers).toEqual([
      [429, 'rate.too_many_tries'],
      [429, 'rate.too_many_tries'],
    ]);
  });

  it('count a name in any letter case as the same name', async () => {
    await start();

    for (const name of ['Ravi', 'RAVI', 'rAvI', 'ravi ', ' RaVi']) {
      await signInAs(name, 'nope');
    }

    expect((await signInAs('ravi', 'nope')).status).toBe(429);
  });

  it('never lock the PIN pad of the same person', async () => {
    await start();

    const staff = await createStaff(testDb.db, {
      branchId,
      account: { username: 'ravi', password: 'a long password' },
    });
    const device = await createDevice(testDb.db, branchId);

    for (let i = 0; i < 6; i += 1) await signInAs('ravi', 'nope');

    expect((await signInAs('ravi', 'a long password')).status).toBe(429);

    const byPin = await call(
      '/auth/pin',
      { staffId: staff.id, pin: '1234' },
      { 'X-Device-Token': device.secret },
    );

    expect(byPin.status).toBe(200);
  });

  it('work again when the 15 minutes are over', async () => {
    await start();
    await createStaff(testDb.db, {
      branchId,
      account: { username: 'ravi', password: 'a long password' },
    });

    for (let i = 0; i < 5; i += 1) await signInAs('ravi', 'nope');

    expect((await signInAs('ravi', 'a long password')).status).toBe(429);

    time += RATE_WINDOW_MS;

    expect((await signInAs('ravi', 'a long password')).status).toBe(200);
  });

  it('are not helped by a right password, which gives back only its own try', async () => {
    await start();
    await createStaff(testDb.db, {
      branchId,
      account: { username: 'ravi', password: 'a long password' },
    });

    for (let i = 0; i < 4; i += 1) await signInAs('ravi', 'nope');

    // Five right ones in a row would be refused if each kept its try
    for (let i = 0; i < 5; i += 1) {
      expect((await signInAs('ravi', 'a long password')).status).toBe(200);
    }

    // The four wrong ones are still counted: one more wrong is the fifth, so the next is refused
    await signInAs('ravi', 'nope');

    expect((await signInAs('ravi', 'a long password')).status).toBe(429);
  });
});

describe('wrong pairing codes', () => {
  async function makeCode(): Promise<string> {
    const owner = await createStaff(testDb.db, { branchId });
    const made = await makePairingCode(
      testDb.db,
      {
        serverId: TEST_SERVER_ID,
        certFingerprint: TEST_FINGERPRINT,
        httpsPort: 3443,
        detectAddress: async () => null,
      },
      {
        staffId: owner.id,
        branchId,
        requestOrigin: 'http://localhost:3000',
      },
    );

    return made.code;
  }

  const join = (code: string) =>
    call('/devices/join', {
      code,
      name: 'Asha phone',
      platform: 'android',
      kind: 'captain',
    });

  it('refuse the eleventh try from one address, even with the right code', async () => {
    await start();

    const code = await makeCode();

    for (let i = 0; i < 10; i += 1) {
      expect((await join('WRONG234')).status).toBe(400);
    }

    expect((await join(code)).status).toBe(429);
  });

  it('still let the right code in while there are tries left', async () => {
    await start();

    const code = await makeCode();

    for (let i = 0; i < 9; i += 1) await join('WRONG234');

    expect((await join(code)).status).toBe(201);
  });
});

describe('wrong setup codes', () => {
  const finish = (code: string) =>
    call('/setup/finish', {}, { [SETUP_CODE_HEADER]: code });

  it('refuse the eleventh try from one address, even with the right code', async () => {
    await start({ setupCode: TEST_SETUP_CODE });

    for (let i = 0; i < 10; i += 1) {
      expect((await finish('WRONG234')).status).toBe(403);
    }

    expect((await finish(TEST_SETUP_CODE)).status).toBe(429);
  });

  it('still let the right code through while there are tries left', async () => {
    await start({ setupCode: TEST_SETUP_CODE });

    for (let i = 0; i < 9; i += 1) await finish('WRONG234');

    // Past the code check: it stops later, because nothing is saved yet
    const answer = await finish(TEST_SETUP_CODE);

    expect(answer.status).toBe(409);
    expect(await codeOf(answer)).toBe('setup.not_ready');
  });
});

describe('the address of a request', () => {
  const fromAddress = (address: string) => ({ 'X-Forwarded-For': address });

  it('is the connection itself when no proxy is trusted, so a made-up header changes nothing', async () => {
    await start();

    for (let i = 0; i < 10; i += 1) {
      await signInAs(`nobody-${i}`, 'nope', fromAddress(`9.9.9.${i}`));
    }

    expect(
      (await signInAs('other', 'nope', fromAddress('8.8.8.8'))).status,
    ).toBe(429);
  });

  it('is the address a trusted proxy reports, so one client cannot use up another one’s tries', async () => {
    await start({ trustProxy: ['loopback'] });

    for (let i = 0; i < 10; i += 1) {
      await signInAs(`nobody-${i}`, 'nope', fromAddress('9.9.9.9'));
    }

    expect(
      (await signInAs('other', 'nope', fromAddress('9.9.9.9'))).status,
    ).toBe(429);
    expect(
      (await signInAs('other', 'nope', fromAddress('8.8.8.8'))).status,
    ).toBe(401);
  });
});
