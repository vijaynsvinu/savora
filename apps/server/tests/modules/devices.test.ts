import {
  DEVICE_TOKEN_HEADER,
  PAIRING_CODE_MINUTES,
  type IDevice,
  type IDeviceSelf,
  type IJoinDeviceResponse,
  type IPairingCode,
  type IPairingQrPayload,
  type IPinPadPerson,
  type ISignInResponse,
} from '@savora/shared';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import * as realtime from '../../src/lib/realtime';
import { requestJoin } from '../../src/modules/devices/devices.service';
import { createBranch, createDevice, createStaff } from '../helpers/seed';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  TEST_FINGERPRINT,
  TEST_SERVER_ID,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let ownerToken: string;
let counter: Awaited<ReturnType<typeof createDevice>>;
// The Wi-Fi address the server would find, changed by tests
let lanAddress: string | null = '192.168.1.20';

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
  expect(response.ok).toBe(true);

  return (await response.json()) as T;
}

async function makeCode(): Promise<IPairingCode> {
  return json<IPairingCode>(
    await call('POST', '/devices/pairing-code', { token: ownerToken }),
  );
}

function joinBody(code: string, name = 'Asha phone') {
  return { code, name, platform: 'android', kind: 'captain' };
}

async function joinNewDevice(): Promise<IJoinDeviceResponse> {
  const { code } = await makeCode();

  return json<IJoinDeviceResponse>(
    await call('POST', '/devices/join', { body: joinBody(code) }),
  );
}

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(
    createTestApp(testDb.db, null, { lanAddress: () => lanAddress }),
  );
  branchId = await createBranch(testDb.db);
  counter = await createDevice(testDb.db, branchId);

  await createStaff(testDb.db, {
    branchId,
    permissions: ['device.manage'],
    account: { username: 'boss', password: 'boss-password-1' },
  });

  // The owner signs in with the password, which needs no device
  const session = await json<ISignInResponse>(
    await call('POST', '/auth/password', {
      body: { username: 'boss', password: 'boss-password-1' },
    }),
  );

  ownerToken = session.token;
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('making a pairing code', () => {
  it('needs a signed-in person who may manage devices', async () => {
    const nobody = await call('POST', '/devices/pairing-code');
    const cashier = await createStaff(testDb.db, {
      branchId,
      permissions: ['bill.create'],
    });
    const session = await json<ISignInResponse>(
      await call('POST', '/auth/pin', {
        device: counter.secret,
        body: { staffId: cashier.id, pin: '1234' },
      }),
    );
    const cashierTry = await call('POST', '/devices/pairing-code', {
      token: session.token,
      device: counter.secret,
    });

    expect(nobody.status).toBe(401);
    expect(cashierTry.status).toBe(403);
    expect((await readErrorBody(cashierTry)).error.code).toBe('auth.forbidden');
  });

  it('gives a code that lasts 10 minutes and a QR with both addresses', async () => {
    const before = Date.now();
    const pairing = await makeCode();
    const payload = JSON.parse(pairing.qr) as IPairingQrPayload;
    const minutes = (Date.parse(pairing.expiresAt) - before) / 60_000;

    expect(minutes).toBeGreaterThan(PAIRING_CODE_MINUTES - 0.5);
    expect(minutes).toBeLessThanOrEqual(PAIRING_CODE_MINUTES + 0.1);
    expect(payload.code).toBe(pairing.code);
    expect(pairing.code).toMatch(/^[A-Z2-9]{8}$/);
    // No setting yet, so the local address is the one the server found
    expect(payload.localUrl).toBe('https://192.168.1.20:3443');
    expect(payload.tunnelUrl).toBeNull();
    expect(payload.serverId).toBe(TEST_SERVER_ID);
    expect(payload.certFingerprint).toBe(TEST_FINGERPRINT);
  });

  it('leaves the local address out rather than naming the computer itself', async () => {
    lanAddress = null;

    // The test calls 127.0.0.1, which no phone could use
    const payload = JSON.parse((await makeCode()).qr) as IPairingQrPayload;

    expect(payload.localUrl).toBeNull();
    lanAddress = '192.168.1.20';
  });

  it('uses the addresses from the settings when they are set', async () => {
    for (const [key, value] of [
      ['network.localUrl', 'http://192.168.1.10:3000'],
      ['network.tunnelUrl', 'https://savora.example.com'],
    ]) {
      await testDb.db.setting.create({
        data: { branchId, key: key!, value: JSON.stringify(value) },
      });
    }

    const payload = JSON.parse((await makeCode()).qr) as IPairingQrPayload;

    // A typed address wins, and is always reached over https on the server's own port
    expect(payload.localUrl).toBe('https://192.168.1.10:3443');
    expect(payload.tunnelUrl).toBe('https://savora.example.com');

    await testDb.db.setting.deleteMany({ where: { branchId } });
  });
});

describe('a device asking about itself', () => {
  async function askAs(secret: string): Promise<IDeviceSelf> {
    return json<IDeviceSelf>(
      await call('GET', '/devices/me', { device: secret }),
    );
  }

  it('tells an approved device where the server is on the Wi-Fi now', async () => {
    const phone = await createDevice(testDb.db, branchId);

    expect((await askAs(phone.secret)).localUrl).toBe(
      'https://192.168.1.20:3443',
    );

    // The router gave the computer a new address
    lanAddress = '192.168.1.57';
    expect((await askAs(phone.secret)).localUrl).toBe(
      'https://192.168.1.57:3443',
    );
    lanAddress = '192.168.1.20';
  });

  it('keeps the address from a device that is not approved yet', async () => {
    const { secret } = await joinNewDevice();
    const waiting = await askAs(secret);

    expect(waiting.status).toBe('pending');
    expect(waiting.localUrl).toBeNull();
  });
});

describe('joining with a code', () => {
  it('works once, and the second try with the same code is refused', async () => {
    const { code } = await makeCode();
    const first = await call('POST', '/devices/join', { body: joinBody(code) });
    const second = await call('POST', '/devices/join', {
      body: joinBody(code, 'Someone else'),
    });

    expect(first.status).toBe(201);
    expect(second.status).toBe(400);
    expect((await readErrorBody(second)).error.code).toBe(
      'device.code_invalid',
    );
  });

  it('lets only one of many phones use the same code at the same moment', async () => {
    const { code } = await makeCode();
    const answers = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        call('POST', '/devices/join', {
          body: joinBody(code, `Phone ${index}`),
        }),
      ),
    );

    expect(answers.filter((answer) => answer.status === 201)).toHaveLength(1);
    expect(answers.filter((answer) => answer.status === 400)).toHaveLength(7);
  });

  it('refuses a wrong code and a code that has run out', async () => {
    const wrong = await call('POST', '/devices/join', {
      body: joinBody('ZZZZZZZZ'),
    });
    const { code } = await makeCode();
    const later = new Date(Date.now() + (PAIRING_CODE_MINUTES + 1) * 60_000);

    await expect(
      requestJoin(testDb.db, joinBody(code) as never, later),
    ).rejects.toMatchObject({ statusCode: 400, code: 'device.code_invalid' });
    expect(wrong.status).toBe(400);
  });

  it('accepts a code typed in lower case with a space', async () => {
    const { code } = await makeCode();
    const typed = `${code.slice(0, 4)} ${code.slice(4)}`.toLowerCase();
    const response = await call('POST', '/devices/join', {
      body: joinBody(typed),
    });

    expect(response.status).toBe(201);
  });

  it('starts the device as waiting, keeps only a hash of its secret, and says who asked', async () => {
    const joined = await joinNewDevice();
    const row = await testDb.db.device.findUniqueOrThrow({
      where: { id: joined.deviceId },
    });

    expect(row.status).toBe('pending');
    expect(row.kind).toBe('captain');
    expect(row.tokenHash).not.toBeNull();
    expect(row.tokenHash).not.toBe(joined.secret);
    expect(JSON.stringify(row)).not.toContain(joined.secret);

    const events = await testDb.db.event.findMany({
      where: { entityId: joined.deviceId },
    });

    expect(events.map((event) => event.type)).toEqual(['device.changed']);
  });

  it('refuses bad details', async () => {
    const { code } = await makeCode();
    const response = await call('POST', '/devices/join', {
      body: { ...joinBody(code), kind: 'toaster' },
    });

    expect(response.status).toBe(400);
  });
});

describe('a device that is waiting', () => {
  it('can ask who it is, and sees it is still waiting', async () => {
    const joined = await joinNewDevice();
    const me = await json<IDevice>(
      await call('GET', '/devices/me', { device: joined.secret }),
    );

    expect(me).toMatchObject({ id: joined.deviceId, status: 'pending' });
    expect(JSON.stringify(me)).not.toContain(joined.secret);
  });

  it('is refused everywhere else, with device.not_approved', async () => {
    const joined = await joinNewDevice();

    for (const [method, path] of [
      ['GET', '/auth/pin-pad'],
      ['POST', '/auth/pin'],
    ] as const) {
      const response = await call(method, path, {
        device: joined.secret,
        ...(method === 'POST'
          ? { body: { staffId: counter.id, pin: '1234' } }
          : {}),
      });

      expect(response.status).toBe(403);
      expect((await readErrorBody(response)).error.code).toBe(
        'device.not_approved',
      );
    }
  });

  it('is told apart from an unknown device, which is a plain 401', async () => {
    for (const device of [undefined, 'made-up-secret']) {
      const response = await call('GET', '/devices/me', { device });

      expect(response.status).toBe(401);
    }
  });
});

describe('approving and blocking', () => {
  it('lets an approved device use the PIN pad and sign in', async () => {
    const joined = await joinNewDevice();
    const staff = await createStaff(testDb.db, { branchId });

    const approved = await json<IDevice>(
      await call('POST', `/devices/${joined.deviceId}/approve`, {
        token: ownerToken,
        body: { kind: 'captain' },
      }),
    );
    const pad = await json<IPinPadPerson[]>(
      await call('GET', '/auth/pin-pad', { device: joined.secret }),
    );
    const session = await json<ISignInResponse>(
      await call('POST', '/auth/pin', {
        device: joined.secret,
        body: { staffId: staff.id, pin: '1234' },
      }),
    );

    expect(approved.status).toBe('approved');
    expect(pad.map((person) => person.id)).toContain(staff.id);
    expect(session.token).toBeTruthy();
  });

  it('answers 409 and writes nothing when the device is already blocked', async () => {
    const joined = await joinNewDevice();
    const url = `/devices/${joined.deviceId}/block`;

    await json(await call('POST', url, { token: ownerToken }));
    const again = await call('POST', url, { token: ownerToken });

    expect(again.status).toBe(409);
    expect(
      await testDb.db.auditLog.count({
        where: { entityId: joined.deviceId, action: 'device.block' },
      }),
    ).toBe(1);
  });

  it('writes an audit row and an event for each change', async () => {
    const joined = await joinNewDevice();

    await call('POST', `/devices/${joined.deviceId}/approve`, {
      token: ownerToken,
      body: { kind: 'captain' },
    });
    await call('POST', `/devices/${joined.deviceId}/block`, {
      token: ownerToken,
    });

    const audits = await testDb.db.auditLog.findMany({
      where: { entity: 'device', entityId: joined.deviceId },
      orderBy: { createdAt: 'asc' },
    });
    const events = await testDb.db.event.findMany({
      where: { entityId: joined.deviceId },
    });

    expect(audits.map((row) => row.action)).toEqual([
      'device.join',
      'device.approve',
      'device.block',
    ]);
    expect(events.map((event) => event.type)).toEqual([
      'device.changed',
      'device.changed',
      'device.changed',
    ]);
  });

  it('only approves a device that is waiting, and only in the same branch', async () => {
    const joined = await joinNewDevice();

    await call('POST', `/devices/${joined.deviceId}/approve`, {
      token: ownerToken,
      body: { kind: 'captain' },
    });

    const again = await call('POST', `/devices/${joined.deviceId}/approve`, {
      token: ownerToken,
      body: { kind: 'captain' },
    });
    const otherBranch = await createBranch(testDb.db);
    const stranger = await createDevice(testDb.db, otherBranch, {
      status: 'pending',
    });
    const crossBranch = await call('POST', `/devices/${stranger.id}/approve`, {
      token: ownerToken,
      body: { kind: 'captain' },
    });

    expect(again.status).toBe(409);
    expect(crossBranch.status).toBe(404);
    expect(
      (await testDb.db.device.findUniqueOrThrow({ where: { id: stranger.id } }))
        .status,
    ).toBe('pending');
  });

  it('refuses a blocked device at once, even with a sign-in token still valid', async () => {
    const joined = await joinNewDevice();
    const staff = await createStaff(testDb.db, { branchId });

    await call('POST', `/devices/${joined.deviceId}/approve`, {
      token: ownerToken,
      body: { kind: 'captain' },
    });

    const session = await json<ISignInResponse>(
      await call('POST', '/auth/pin', {
        device: joined.secret,
        body: { staffId: staff.id, pin: '1234' },
      }),
    );
    const meBefore = await call('GET', '/auth/me', {
      token: session.token,
      device: joined.secret,
    });

    await call('POST', `/devices/${joined.deviceId}/block`, {
      token: ownerToken,
    });

    const meAfter = await call('GET', '/auth/me', {
      token: session.token,
      device: joined.secret,
    });
    const padAfter = await call('GET', '/auth/pin-pad', {
      device: joined.secret,
    });

    expect(meBefore.status).toBe(200);
    expect(meAfter.status).toBe(403);
    expect((await readErrorBody(meAfter)).error.code).toBe(
      'device.not_approved',
    );
    expect(padAfter.status).toBe(403);
  });

  it('cuts the live connections of the device that is blocked', async () => {
    const joined = await joinNewDevice();
    const spy = vi.spyOn(realtime, 'disconnectDevice');

    await call('POST', `/devices/${joined.deviceId}/block`, {
      token: ownerToken,
    });

    expect(spy).toHaveBeenCalledWith(joined.deviceId);
    spy.mockRestore();
  });

  it('declines a waiting device by blocking it, and a blocked device found again can be approved', async () => {
    const joined = await joinNewDevice();

    await call('POST', `/devices/${joined.deviceId}/block`, {
      token: ownerToken,
    });

    const approve = await json<IDevice>(
      await call('POST', `/devices/${joined.deviceId}/approve`, {
        token: ownerToken,
        body: { kind: 'captain' },
      }),
    );
    const pad = await call('GET', '/auth/pin-pad', { device: joined.secret });

    expect(approve.status).toBe('approved');
    expect(pad.status).toBe(200);
  });

  it('connects the device again when it is renamed, so the list of who is connected shows the new name', async () => {
    const joined = await joinNewDevice();
    const spy = vi.spyOn(realtime, 'disconnectDevice');

    await call('PUT', `/devices/${joined.deviceId}`, {
      token: ownerToken,
      body: { name: 'Back counter', kind: 'captain' },
    });

    expect(spy).toHaveBeenCalledWith(joined.deviceId);
    spy.mockRestore();
  });

  it('renames a device and changes its kind', async () => {
    const joined = await joinNewDevice();
    const updated = await json<IDevice>(
      await call('PUT', `/devices/${joined.deviceId}`, {
        token: ownerToken,
        body: { name: 'Front counter', kind: 'counter' },
      }),
    );

    expect(updated).toMatchObject({ name: 'Front counter', kind: 'counter' });
  });

  it('lists the devices of the branch, without any secret', async () => {
    const list = await json<IDevice[]>(
      await call('GET', '/devices', { token: ownerToken }),
    );

    expect(list.length).toBeGreaterThan(3);
    expect(JSON.stringify(list)).not.toMatch(/tokenHash|secret/);
  });

  it('refuses a bad device id', async () => {
    const response = await call('POST', '/devices/not-an-id/approve', {
      token: ownerToken,
    });

    expect(response.status).toBe(400);
  });
});

describe('the PIN pad', () => {
  it('lists active people of the branch who have a PIN, and nothing secret', async () => {
    const branch = await createBranch(testDb.db);
    const device = await createDevice(testDb.db, branch);
    const active = await createStaff(testDb.db, { branchId: branch });

    await createStaff(testDb.db, { branchId: branch, pin: null });
    await createStaff(testDb.db, { branchId: branch, status: 'inactive' });
    await createStaff(testDb.db, { branchId });

    const pad = await json<IPinPadPerson[]>(
      await call('GET', '/auth/pin-pad', { device: device.secret }),
    );

    expect(pad.map((person) => person.id)).toEqual([active.id]);
    expect(Object.keys(pad[0] ?? {}).sort()).toEqual([
      'id',
      'name',
      'onShift',
      'roleName',
    ]);
  });

  it('needs an approved device', async () => {
    const response = await call('GET', '/auth/pin-pad');

    expect(response.status).toBe(401);
  });

  it('does not sign in a person of another branch on this device', async () => {
    const other = await createBranch(testDb.db);
    const stranger = await createStaff(testDb.db, { branchId: other });
    const response = await call('POST', '/auth/pin', {
      device: counter.secret,
      body: { staffId: stranger.id, pin: '1234' },
    });

    expect(response.status).toBe(401);
    expect((await readErrorBody(response)).error.code).toBe('auth.invalid_pin');
  });
});

describe('an early cut-off for a person', () => {
  it('stops a signed-in person who is made inactive or removed, without waiting 12 hours', async () => {
    for (const change of [
      { status: 'inactive' as const },
      { deletedAt: new Date() },
    ]) {
      const staff = await createStaff(testDb.db, { branchId });
      const session = await json<ISignInResponse>(
        await call('POST', '/auth/pin', {
          device: counter.secret,
          body: { staffId: staff.id, pin: '1234' },
        }),
      );

      expect(
        (
          await call('GET', '/auth/me', {
            token: session.token,
            device: counter.secret,
          })
        ).status,
      ).toBe(200);

      await testDb.db.staff.update({ where: { id: staff.id }, data: change });

      expect(
        (
          await call('GET', '/auth/me', {
            token: session.token,
            device: counter.secret,
          })
        ).status,
      ).toBe(401);
    }
  });
});

// Security review, 29 Dec 2026 (L2): what a phone asks to be is only a suggestion
describe('the kind of a device', () => {
  async function joinAs(kind: string): Promise<IJoinDeviceResponse> {
    const { code } = await makeCode();

    return json<IJoinDeviceResponse>(
      await call('POST', '/devices/join', {
        body: { ...joinBody(code, 'Kitchen'), kind },
      }),
    );
  }

  it('is set by the person who approves it, not by what the device asked for', async () => {
    const joined = await joinAs('owner');
    const waiting = await testDb.db.device.findUniqueOrThrow({
      where: { id: joined.deviceId },
    });

    // Shown on the Devices list as what it asked for, to be confirmed
    expect(waiting.kind).toBe('owner');

    const approved = await json<IDevice>(
      await call('POST', `/devices/${joined.deviceId}/approve`, {
        token: ownerToken,
        body: { kind: 'kitchen' },
      }),
    );

    expect(approved).toMatchObject({
      kind: 'kitchen',
      status: 'approved',
      // The kind the approver chose brings its own focus default
      startsInFocus: true,
    });
  });

  it('must be given to approve, and must be a known kind', async () => {
    const joined = await joinAs('counter');

    for (const body of [undefined, {}, { kind: 'admin' }]) {
      const response = await call(
        'POST',
        `/devices/${joined.deviceId}/approve`,
        { token: ownerToken, body },
      );

      expect(response.status).toBe(400);
    }

    expect(
      (
        await testDb.db.device.findUniqueOrThrow({
          where: { id: joined.deviceId },
        })
      ).status,
    ).toBe('pending');
  });
});

describe('starting in focus mode', () => {
  async function join(kind: string): Promise<string> {
    const { code } = await makeCode();
    const joined = await json<IJoinDeviceResponse>(
      await call('POST', '/devices/join', {
        body: { ...joinBody(code), kind },
      }),
    );

    return joined.deviceId;
  }

  async function read(deviceId: string): Promise<IDevice> {
    const list = await json<IDevice[]>(
      await call('GET', '/devices', { token: ownerToken }),
    );

    return list.find((item) => item.id === deviceId)!;
  }

  async function update(deviceId: string, body: object): Promise<IDevice> {
    return json<IDevice>(
      await call('PUT', `/devices/${deviceId}`, {
        token: ownerToken,
        body: { name: 'Screen', ...body },
      }),
    );
  }

  it('is on for kitchen and token screens and off for the rest', async () => {
    expect((await read(await join('kitchen'))).startsInFocus).toBe(true);
    expect((await read(await join('token_screen'))).startsInFocus).toBe(true);
    expect((await read(await join('captain'))).startsInFocus).toBe(false);
    expect((await read(await join('counter'))).startsInFocus).toBe(false);
  });

  it('is kept when left out, and follows a new kind', async () => {
    const id = await join('counter');

    expect(
      (await update(id, { kind: 'counter', startsInFocus: true }))
        .startsInFocus,
    ).toBe(true);
    expect((await update(id, { kind: 'counter' })).startsInFocus).toBe(true);
    // A new kind brings its own default, unless one is given
    expect((await update(id, { kind: 'captain' })).startsInFocus).toBe(false);
    expect((await update(id, { kind: 'kitchen' })).startsInFocus).toBe(true);
    expect(
      (await update(id, { kind: 'token_screen', startsInFocus: false }))
        .startsInFocus,
    ).toBe(false);
  });

  it('tells the screens, without cutting the device off', async () => {
    const id = await join('counter');
    await update(id, { kind: 'counter' });
    const disconnect = vi.spyOn(realtime, 'disconnectDevice');

    await update(id, { kind: 'counter', startsInFocus: true });

    const event = await testDb.db.event.findFirst({
      where: { type: 'device.changed', entityId: id },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(event!.payload!)).toMatchObject({ startsInFocus: true });
    expect(disconnect).not.toHaveBeenCalled();
    disconnect.mockRestore();
  });
});

describe('leaving focus mode on a locked screen', () => {
  let screen: Awaited<ReturnType<typeof createDevice>>;

  beforeEach(async () => {
    screen = await createDevice(testDb.db, branchId, { kind: 'kitchen' });
  });

  const manager = (options: object = {}) =>
    createStaff(testDb.db, {
      branchId,
      permissions: ['device.manage'],
      ...options,
    });

  const exit = (approverStaffId: string, approverPin = '1234') =>
    call('POST', '/devices/focus-exit', {
      device: screen.secret,
      body: { approverStaffId, approverPin },
    });

  const countAudits = () =>
    testDb.db.auditLog.count({
      where: { action: 'device.focus_exit', entityId: screen.id },
    });

  it('lets a manager out, and writes who it was', async () => {
    const boss = await manager();

    // More right answers than the three wrong ones that lock a name
    for (let i = 0; i < 5; i += 1) {
      expect((await exit(boss.id)).status).toBe(204);
    }

    expect(await countAudits()).toBe(5);
    const audit = await testDb.db.auditLog.findFirst({
      where: { action: 'device.focus_exit', entityId: screen.id },
    });
    expect(audit?.userId).toBe(boss.id);
  });

  it('keeps a person without device.manage in, however often they try', async () => {
    const cook = await manager({ permissions: ['bill.create'] });

    for (let i = 0; i < 5; i += 1) {
      const response = await exit(cook.id);

      expect(response.status).toBe(403);
      expect((await readErrorBody(response)).error.code).toBe('auth.forbidden');
    }

    expect(await countAudits()).toBe(0);
  });

  it('counts a wrong PIN with the sign-in lock of the name (SI-01)', async () => {
    const boss = await manager();

    expect((await exit(boss.id, '9999')).status).toBe(401);
    expect((await exit(boss.id, '9999')).status).toBe(401);
    // The third wrong one locks the name, for signing in too
    expect((await exit(boss.id, '9999')).status).toBe(429);
    expect((await exit(boss.id)).status).toBe(429);
    const signIn = await call('POST', '/auth/pin', {
      device: screen.secret,
      body: { staffId: boss.id, pin: '1234' },
    });

    expect(signIn.status).toBe(429);
    expect(await countAudits()).toBe(0);
  });

  it('refuses a manager of another branch', async () => {
    const other = await createBranch(testDb.db);
    const boss = await manager({ branchId: other });

    expect((await exit(boss.id)).status).toBe(401);
  });

  it('needs an approved device', async () => {
    const boss = await manager();
    const body = { approverStaffId: boss.id, approverPin: '1234' };
    const nobody = await call('POST', '/devices/focus-exit', { body });
    const waiting = await createDevice(testDb.db, branchId, {
      status: 'pending',
    });
    const blocked = await createDevice(testDb.db, branchId, {
      status: 'blocked',
    });

    expect(nobody.status).toBe(401);
    for (const device of [waiting, blocked]) {
      const response = await call('POST', '/devices/focus-exit', {
        device: device.secret,
        body,
      });

      expect(response.status).toBe(403);
    }
  });
});
