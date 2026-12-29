import {
  DEVICE_PIN_LOCK_MINUTES,
  DEVICE_PIN_WINDOW_MINUTES,
  MAX_WRONG_PINS,
  MAX_WRONG_PINS_PER_DEVICE,
  type IStaffContext,
  type ISignInResponse,
  type TApiErrorBody,
  type TPermission,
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

import * as passwords from '../../src/lib/passwords';

import { testEnv } from '../helpers/testApp';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  type ITestServer,
} from '../helpers/testApp';
import { createBranch, createDevice, createStaff } from '../helpers/seed';
import { createTestDb, type ITestDb } from '../helpers/testDb';
import {
  signInWithPassword,
  signInWithPin as signInWithPinOnDevice,
} from '../../src/modules/auth/auth.service';
import { deviceTryCounter } from '../../src/modules/auth/signInLocks';

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let device: Awaited<ReturnType<typeof createDevice>>;

// Every PIN sign-in in these tests happens on the same approved device
function signInWithPin(
  db: Parameters<typeof signInWithPinOnDevice>[0],
  jwtSecret: string,
  body: Parameters<typeof signInWithPinOnDevice>[2],
  now?: Date,
) {
  return signInWithPinOnDevice(db, jwtSecret, body, device.request, now);
}

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  device = await createDevice(testDb.db, branchId);
});

// A fresh device for each test, so the wrong PINs of one test never lock the PIN pad for the next
beforeEach(async () => {
  device = await createDevice(testDb.db, branchId);
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-Token': device.secret,
    },
    body: JSON.stringify(body),
  });
}

function pinBody(staffId: string, pin: string) {
  return { staffId, pin };
}

describe('POST /auth/pin', () => {
  it('signs in with the right PIN and returns the role permissions', async () => {
    const staff = await createStaff(testDb.db, {
      branchId,
      permissions: ['bill.create', 'bill.discount'],
    });
    const response = await post('/auth/pin', pinBody(staff.id, '1234'));
    const body = (await response.json()) as ISignInResponse;

    expect(response.status).toBe(200);
    expect(body.staff).toMatchObject({ id: staff.id, branchId });
    expect(body.permissions).toEqual(['bill.create', 'bill.discount']);
    expect(Date.parse(body.expiresAt)).toBeGreaterThan(Date.now());
    expect(JSON.stringify(body)).not.toContain('pinHash');
  });

  it('gives a token that GET /auth/me understands', async () => {
    const staff = await createStaff(testDb.db, {
      branchId,
      permissions: ['kot.view'],
    });
    const signIn = (await (
      await post('/auth/pin', pinBody(staff.id, '1234'))
    ).json()) as ISignInResponse;
    const me = await fetch(`${server.baseUrl}/api/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${signIn.token}`,
        'X-Device-Token': device.secret,
      },
    });

    expect(await me.json()).toEqual({
      staffId: staff.id,
      branchId,
      roleId: staff.roleId,
      permissions: ['kot.view'],
      // A PIN sign-in belongs to the device it was made on
      deviceId: device.id,
    } satisfies IStaffContext);
  });

  it('refuses a wrong PIN with 401 and the shared error body', async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const response = await post('/auth/pin', pinBody(staff.id, '9999'));

    expect(response.status).toBe(401);
    expect(await readErrorBody(response)).toEqual({
      error: { code: 'auth.invalid_pin', message: 'That PIN is not correct.' },
    } satisfies TApiErrorBody);
  });

  it('gives the same answer for a name that does not exist', async () => {
    const response = await post(
      '/auth/pin',
      pinBody('6b1c2f0e-5a3d-4c6e-9d1a-0123456789ab', '1234'),
    );

    expect(response.status).toBe(401);
    expect((await readErrorBody(response)).error.code).toBe('auth.invalid_pin');
  });

  it('refuses a PIN that is not 4 to 6 digits with a 400', async () => {
    const staff = await createStaff(testDb.db, { branchId });

    for (const pin of ['123', '1234567', 'abcd', '']) {
      const response = await post('/auth/pin', pinBody(staff.id, pin));

      expect(response.status).toBe(400);
    }
  });

  it('refuses inactive staff, staff with no PIN and removed staff', async () => {
    const inactive = await createStaff(testDb.db, {
      branchId,
      status: 'inactive',
    });
    const noPin = await createStaff(testDb.db, { branchId, pin: null });
    const removed = await createStaff(testDb.db, { branchId });

    await testDb.db.staff.update({
      where: { id: removed.id },
      data: { deletedAt: new Date() },
    });

    const roleRemoved = await createStaff(testDb.db, { branchId });

    await testDb.db.role.update({
      where: { id: roleRemoved.roleId },
      data: { deletedAt: new Date() },
    });

    for (const staff of [inactive, noPin, removed, roleRemoved]) {
      const response = await post('/auth/pin', pinBody(staff.id, '1234'));

      expect(response.status).toBe(401);
    }
  });
});

describe('three wrong PINs', () => {
  it('lock the name for 5 minutes, even for the right PIN', async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const now = new Date('2026-12-22T10:00:00Z');
    const secret = testEnv.JWT_SECRET;

    for (let attempt = 1; attempt < MAX_WRONG_PINS; attempt += 1) {
      await expect(
        signInWithPin(testDb.db, secret, pinBody(staff.id, '0000'), now),
      ).rejects.toMatchObject({ statusCode: 401, code: 'auth.invalid_pin' });
    }

    // The third wrong try answers that the name is locked
    await expect(
      signInWithPin(testDb.db, secret, pinBody(staff.id, '0000'), now),
    ).rejects.toMatchObject({
      statusCode: 429,
      code: 'auth.pin_locked',
      message: 'Too many wrong tries. Try again in 5 minutes.',
      // The screens fill the {minutes} of their translation from this
      details: { minutes: 5 },
    });

    // The right PIN is refused while locked, and the time left counts down
    await expect(
      signInWithPin(
        testDb.db,
        secret,
        pinBody(staff.id, '1234'),
        new Date('2026-12-22T10:03:30Z'),
      ),
    ).rejects.toMatchObject({
      statusCode: 429,
      message: 'Too many wrong tries. Try again in 2 minutes.',
      details: { minutes: 2 },
    });

    // After the 5 minutes the right PIN works again, and the count starts again
    const session = await signInWithPin(
      testDb.db,
      secret,
      pinBody(staff.id, '1234'),
      new Date('2026-12-22T10:05:01Z'),
    );

    expect(session.staff.id).toBe(staff.id);

    const after = await testDb.db.staff.findUniqueOrThrow({
      where: { id: staff.id },
    });

    expect(after.failedPinCount).toBe(0);
    expect(after.pinLockedUntil).toBeNull();
  });

  it('start again from zero once the lock has ended', async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const secret = testEnv.JWT_SECRET;
    const first = new Date('2026-12-22T10:00:00Z');
    const later = new Date('2026-12-22T11:00:00Z');

    for (let attempt = 0; attempt < MAX_WRONG_PINS; attempt += 1) {
      await signInWithPin(
        testDb.db,
        secret,
        pinBody(staff.id, '0000'),
        first,
      ).catch(() => undefined);
    }

    // One wrong try an hour later is a normal 401, not a new lock
    await expect(
      signInWithPin(testDb.db, secret, pinBody(staff.id, '0000'), later),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('are forgotten after a right PIN', async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const secret = testEnv.JWT_SECRET;
    const now = new Date('2026-12-22T10:00:00Z');

    for (let attempt = 1; attempt < MAX_WRONG_PINS; attempt += 1) {
      await signInWithPin(
        testDb.db,
        secret,
        pinBody(staff.id, '0000'),
        now,
      ).catch(() => undefined);
    }
    await signInWithPin(testDb.db, secret, pinBody(staff.id, '1234'), now);

    // Two more wrong tries must not lock, because the count was cleared
    for (let attempt = 1; attempt < MAX_WRONG_PINS; attempt += 1) {
      await expect(
        signInWithPin(testDb.db, secret, pinBody(staff.id, '0000'), now),
      ).rejects.toMatchObject({ statusCode: 401 });
    }
  });

  it('do not lock other staff', async () => {
    const locked = await createStaff(testDb.db, { branchId });
    const other = await createStaff(testDb.db, { branchId });
    const secret = testEnv.JWT_SECRET;
    const now = new Date('2026-12-22T10:00:00Z');

    for (let attempt = 0; attempt < MAX_WRONG_PINS; attempt += 1) {
      await signInWithPin(
        testDb.db,
        secret,
        pinBody(locked.id, '0000'),
        now,
      ).catch(() => undefined);
    }

    const session = await signInWithPin(
      testDb.db,
      secret,
      pinBody(other.id, '1234'),
      now,
    );

    expect(session.staff.id).toBe(other.id);
  });

  it('let only three of many guesses sent at the same moment be checked', async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const secret = testEnv.JWT_SECRET;
    const now = new Date('2026-12-22T10:00:00Z');
    const checkSpy = vi.spyOn(passwords, 'verifySecret');

    // A 4 digit PIN has 10,000 values. If the lock were checked only before the slow check,
    // all of these would be checked, and one could be right.
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, index) =>
        signInWithPin(
          testDb.db,
          secret,
          pinBody(
            staff.id,
            index === 29 ? '1234' : String(index).padStart(4, '0'),
          ),
          now,
        ).then(
          () => 'signed-in',
          (error: { code: string }) => error.code,
        ),
      ),
    );

    expect(checkSpy).toHaveBeenCalledTimes(MAX_WRONG_PINS);
    expect(
      results.filter((result) => result === 'auth.pin_locked').length,
    ).toBeGreaterThanOrEqual(30 - MAX_WRONG_PINS);

    checkSpy.mockRestore();
  });

  it('end a count left full by a request that failed half way, after 5 minutes', async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const secret = testEnv.JWT_SECRET;
    const now = new Date('2026-12-22T10:00:00Z');

    // As if the third try had crashed before it was recorded: full count, no lock
    await testDb.db.staff.update({
      where: { id: staff.id },
      data: { failedPinCount: MAX_WRONG_PINS },
    });

    await expect(
      signInWithPin(testDb.db, secret, pinBody(staff.id, '1234'), now),
    ).rejects.toMatchObject({ statusCode: 429, code: 'auth.pin_locked' });

    const session = await signInWithPin(
      testDb.db,
      secret,
      pinBody(staff.id, '1234'),
      new Date('2026-12-22T10:05:01Z'),
    );

    expect(session.staff.id).toBe(staff.id);
  });

  it('count correctly when the wrong tries arrive at the same time', async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const secret = testEnv.JWT_SECRET;
    const now = new Date('2026-12-22T10:00:00Z');

    await Promise.all(
      Array.from({ length: MAX_WRONG_PINS }, () =>
        signInWithPin(testDb.db, secret, pinBody(staff.id, '0000'), now).catch(
          () => undefined,
        ),
      ),
    );

    const after = await testDb.db.staff.findUniqueOrThrow({
      where: { id: staff.id },
    });

    expect(after.pinLockedUntil).not.toBeNull();
  });
});

describe('ten wrong PINs within 15 minutes on one device (SI-05)', () => {
  const secret = testEnv.JWT_SECRET;
  const now = new Date('2026-12-22T10:00:00Z');

  // Two wrong PINs each for five names: no name is locked, but the device has seen ten in a row
  async function tryNamesOneAfterAnother(): Promise<string[]> {
    const codes: string[] = [];
    const namesNeeded = MAX_WRONG_PINS_PER_DEVICE / (MAX_WRONG_PINS - 1);

    for (let name = 0; name < namesNeeded; name += 1) {
      const staff = await createStaff(testDb.db, { branchId });

      for (let attempt = 1; attempt < MAX_WRONG_PINS; attempt += 1) {
        codes.push(
          await signInWithPin(
            testDb.db,
            secret,
            pinBody(staff.id, '0000'),
            now,
          ).then(
            () => 'signed-in',
            (error: { code: string }) => error.code,
          ),
        );
      }
    }

    return codes;
  }

  it('lock its PIN pad for 15 minutes, even for another name with the right PIN', async () => {
    const codes = await tryNamesOneAfterAnother();
    const honest = await createStaff(testDb.db, { branchId });

    expect(
      codes.slice(0, -1).every((code) => code === 'auth.invalid_pin'),
    ).toBe(true);
    // The tenth wrong PIN answers that the device is locked
    expect(codes.at(-1)).toBe('auth.device_pin_locked');

    await expect(
      signInWithPin(testDb.db, secret, pinBody(honest.id, '1234'), now),
    ).rejects.toMatchObject({
      statusCode: 429,
      code: 'auth.device_pin_locked',
      message: `Too many wrong PINs on this device. Try again in ${DEVICE_PIN_LOCK_MINUTES} minutes.`,
      details: { minutes: DEVICE_PIN_LOCK_MINUTES },
    });

    // Another device is not affected
    const otherDevice = await createDevice(testDb.db, branchId);
    const session = await signInWithPinOnDevice(
      testDb.db,
      secret,
      pinBody(honest.id, '1234'),
      otherDevice.request,
      now,
    );

    expect(session.staff.id).toBe(honest.id);

    // After 15 minutes this device works again, and its count starts from zero
    const later = new Date(
      now.getTime() + DEVICE_PIN_LOCK_MINUTES * 60_000 + 1000,
    );

    await signInWithPin(testDb.db, secret, pinBody(honest.id, '1234'), later);

    const after = await testDb.db.device.findUniqueOrThrow({
      where: { id: device.id },
    });

    expect(after.failedPinCount).toBe(0);
    expect(after.pinLockedUntil).toBeNull();
  });

  it('count names that do not exist or belong to another branch', async () => {
    const otherBranchId = await createBranch(testDb.db);
    const stranger = await createStaff(testDb.db, { branchId: otherBranchId });
    const missingId = '019b4a00-0000-7000-8000-000000000000';

    for (
      let attempt = 0;
      attempt < MAX_WRONG_PINS_PER_DEVICE / 2;
      attempt += 1
    ) {
      await signInWithPin(
        testDb.db,
        secret,
        pinBody(stranger.id, '1234'),
        now,
      ).catch(() => undefined);
      await signInWithPin(
        testDb.db,
        secret,
        pinBody(missingId, '1234'),
        now,
      ).catch(() => undefined);
    }

    const after = await testDb.db.device.findUniqueOrThrow({
      where: { id: device.id },
    });

    expect(after.pinLockedUntil).not.toBeNull();
  });

  it('are not wiped by a right PIN in between, which gives back only its own try', async () => {
    const insider = await createStaff(testDb.db, { branchId });
    const codes: string[] = [];

    // Eight wrong PINs over four names, then the person's own right PIN, then two more wrong
    for (let name = 0; name < 4; name += 1) {
      const staff = await createStaff(testDb.db, { branchId });

      for (let attempt = 0; attempt < 2; attempt += 1) {
        await signInWithPin(
          testDb.db,
          secret,
          pinBody(staff.id, '0000'),
          now,
        ).catch(() => undefined);
      }
    }

    await signInWithPin(testDb.db, secret, pinBody(insider.id, '1234'), now);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const staff = await createStaff(testDb.db, { branchId });

      codes.push(
        await signInWithPin(
          testDb.db,
          secret,
          pinBody(staff.id, '0000'),
          now,
        ).then(
          () => 'signed-in',
          (error: { code: string }) => error.code,
        ),
      );
    }

    expect(codes).toEqual(['auth.invalid_pin', 'auth.device_pin_locked']);
  });

  it('start again from zero once 15 minutes have passed since the first one', async () => {
    const later = new Date(
      now.getTime() + (DEVICE_PIN_WINDOW_MINUTES + 1) * 60_000,
    );

    for (
      let attempt = 0;
      attempt < MAX_WRONG_PINS_PER_DEVICE - 1;
      attempt += 1
    ) {
      await signInWithPin(
        testDb.db,
        secret,
        pinBody('019b4a00-0000-7000-8000-000000000001', '0000'),
        now,
      ).catch(() => undefined);
    }

    await expect(
      signInWithPin(
        testDb.db,
        secret,
        pinBody('019b4a00-0000-7000-8000-000000000001', '0000'),
        later,
      ),
    ).rejects.toMatchObject({ statusCode: 401, code: 'auth.invalid_pin' });

    const after = await testDb.db.device.findUniqueOrThrow({
      where: { id: device.id },
    });

    expect(after.failedPinCount).toBe(1);
  });

  it('refuse a sign-in over the limit without locking, and give the name its try back', async () => {
    const staff = await createStaff(testDb.db, { branchId });

    // As if ten tries were still being checked: the count is full but nothing is locked yet
    await testDb.db.device.update({
      where: { id: device.id },
      data: { failedPinCount: MAX_WRONG_PINS_PER_DEVICE, pinTriesSince: now },
    });

    await expect(
      signInWithPin(testDb.db, secret, pinBody(staff.id, '1234'), now),
    ).rejects.toMatchObject({
      statusCode: 429,
      code: 'auth.device_pin_locked',
    });

    const deviceAfter = await testDb.db.device.findUniqueOrThrow({
      where: { id: device.id },
    });
    const staffAfter = await testDb.db.staff.findUniqueOrThrow({
      where: { id: staff.id },
    });

    // Only a wrong answer locks, and the PIN that was never checked costs the name nothing
    expect(deviceAfter.pinLockedUntil).toBeNull();
    expect(deviceAfter.failedPinCount).toBe(MAX_WRONG_PINS_PER_DEVICE);
    expect(staffAfter.failedPinCount).toBe(0);
  });

  it("give back a right PIN's try only in the window it was counted in", async () => {
    const later = new Date(
      now.getTime() + (DEVICE_PIN_WINDOW_MINUTES + 1) * 60_000,
    );
    // A right PIN still being checked, counted in the window that starts now
    const rightPin = deviceTryCounter(testDb.db, device.id);

    await rightPin.addTry(now);

    // A wrong guess after that window ended starts a new one
    await signInWithPin(
      testDb.db,
      secret,
      pinBody('019b4a00-0000-7000-8000-000000000002', '0000'),
      later,
    ).catch(() => undefined);

    // The right PIN finishes: giving its try back must not erase the new window's wrong guess
    await rightPin.releaseTry();

    const after = await testDb.db.device.findUniqueOrThrow({
      where: { id: device.id },
    });

    expect(after.failedPinCount).toBe(1);
  });

  it('are not used up by a burst of guesses on one name', async () => {
    const staff = await createStaff(testDb.db, { branchId });

    await Promise.all(
      Array.from({ length: 30 }, () =>
        signInWithPin(testDb.db, secret, pinBody(staff.id, '0000'), now).catch(
          () => undefined,
        ),
      ),
    );

    const after = await testDb.db.device.findUniqueOrThrow({
      where: { id: device.id },
    });

    // Only the name's three tries reach the device; the other 27 stop at the name's lock
    expect(after.failedPinCount).toBe(MAX_WRONG_PINS);
    expect(after.pinLockedUntil).toBeNull();
  });

  it('do not count a name that is already locked', async () => {
    const staff = await createStaff(testDb.db, { branchId });

    for (let attempt = 0; attempt < MAX_WRONG_PINS + 5; attempt += 1) {
      await signInWithPin(
        testDb.db,
        secret,
        pinBody(staff.id, '0000'),
        now,
      ).catch(() => undefined);
    }

    const after = await testDb.db.device.findUniqueOrThrow({
      where: { id: device.id },
    });

    // Only the tries that reached the PIN check count; the rest were refused by the name's lock
    expect(after.failedPinCount).toBe(MAX_WRONG_PINS);
    expect(after.pinLockedUntil).toBeNull();
  });
});

describe('POST /auth/password', () => {
  it('signs in an owner with a username and password', async () => {
    const owner = await createStaff(testDb.db, {
      branchId,
      permissions: ['settings.manage'],
      account: { username: 'owner', password: 'correct horse battery' },
    });
    const response = await post('/auth/password', {
      username: 'owner',
      password: 'correct horse battery',
    });
    const body = (await response.json()) as ISignInResponse;

    expect(response.status).toBe(200);
    expect(body.staff.id).toBe(owner.id);
    expect(body.permissions).toEqual(['settings.manage']);
  });

  it('refuses a wrong password, an unknown username and a switched-off account the same way', async () => {
    await createStaff(testDb.db, {
      branchId,
      account: { username: 'manager', password: 'a long password' },
    });
    await createStaff(testDb.db, {
      branchId,
      account: {
        username: 'ex-manager',
        password: 'a long password',
        isActive: false,
      },
    });

    for (const body of [
      { username: 'manager', password: 'wrong password' },
      { username: 'nobody', password: 'a long password' },
      { username: 'ex-manager', password: 'a long password' },
    ]) {
      const response = await post('/auth/password', body);

      expect(response.status).toBe(401);
      expect((await readErrorBody(response)).error.code).toBe(
        'auth.invalid_credentials',
      );
    }
  });

  it('does not use the PIN counter: wrong passwords never lock the PIN of the same person', async () => {
    const staff = await createStaff(testDb.db, {
      branchId,
      account: { username: 'locked-owner', password: 'a long password' },
    });
    const secret = testEnv.JWT_SECRET;
    const now = new Date('2026-12-22T10:00:00Z');
    const wrong = { username: 'locked-owner', password: 'nope' };

    for (let i = 0; i < 5; i += 1) {
      await expect(
        signInWithPassword(testDb.db, secret, wrong, now),
      ).rejects.toMatchObject({ statusCode: 401 });
    }

    const row = await testDb.db.staff.findUniqueOrThrow({
      where: { id: staff.id },
      select: { failedPinCount: true, pinLockedUntil: true },
    });

    expect(row).toEqual({ failedPinCount: 0, pinLockedUntil: null });
    await expect(
      signInWithPin(testDb.db, secret, pinBody(staff.id, '1234'), now),
    ).resolves.toMatchObject({ staff: { id: staff.id } });
  });
});

describe('GET /auth/me', () => {
  it("stops a token at once when the person's role is removed", async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const signedIn = await post('/auth/pin', pinBody(staff.id, '1234'));
    const { token } = (await signedIn.json()) as ISignInResponse;
    const headers = {
      Authorization: `Bearer ${token}`,
      'X-Device-Token': device.secret,
    };
    const me = () => fetch(`${server.baseUrl}/api/v1/auth/me`, { headers });

    expect((await me()).status).toBe(200);

    await testDb.db.role.update({
      where: { id: staff.roleId },
      data: { deletedAt: new Date() },
    });

    expect((await me()).status).toBe(401);
  });

  it('needs a token', async () => {
    for (const headers of [
      {},
      { Authorization: 'Bearer nonsense' },
      { Authorization: 'Basic abc' },
    ]) {
      const response = await fetch(`${server.baseUrl}/api/v1/auth/me`, {
        headers,
      });

      expect(response.status).toBe(401);
      expect((await readErrorBody(response)).error.code).toBe(
        'auth.unauthorized',
      );
    }
  });
});

// Security review, 29 Dec 2026 (M1)
describe('a PIN sign-in token', () => {
  async function pinSession(permissions: TPermission[] = ['bill.create']) {
    const staff = await createStaff(testDb.db, { branchId, permissions });
    const session = (await (
      await post('/auth/pin', pinBody(staff.id, '1234'))
    ).json()) as ISignInResponse;

    return { staff, token: session.token };
  }

  function me(token: string, deviceSecret?: string) {
    return fetch(`${server.baseUrl}/api/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
        ...(deviceSecret ? { 'X-Device-Token': deviceSecret } : {}),
      },
    });
  }

  it('works only with the secret of the device it was made on', async () => {
    const { token } = await pinSession();
    const other = await createDevice(testDb.db, branchId);

    expect((await me(token, device.secret)).status).toBe(200);

    for (const answer of [
      await me(token),
      await me(token, other.secret),
      await me(token, 'not-a-real-secret'),
    ]) {
      expect(answer.status).toBe(401);
      expect((await readErrorBody(answer)).error.code).toBe(
        'auth.unauthorized',
      );
    }
  });

  it('stops working the moment the device is blocked', async () => {
    const { token } = await pinSession();

    await testDb.db.device.update({
      where: { id: device.id },
      data: { status: 'blocked' },
    });

    const answer = await me(token, device.secret);

    expect(answer.status).toBe(403);
    expect((await readErrorBody(answer)).error.code).toBe(
      'device.not_approved',
    );
  });
});

describe('POST /auth/sign-out', () => {
  function signOut(headers: Record<string, string>) {
    return fetch(`${server.baseUrl}/api/v1/auth/sign-out`, {
      method: 'POST',
      headers,
    });
  }

  it('ends this token and every other token of the person, and writes it down', async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const first = (await (
      await post('/auth/pin', pinBody(staff.id, '1234'))
    ).json()) as ISignInResponse;
    const firstDevice = device;

    device = await createDevice(testDb.db, branchId);

    const second = (await (
      await post('/auth/pin', pinBody(staff.id, '1234'))
    ).json()) as ISignInResponse;
    const headersOf = (token: string, secret: string) => ({
      Authorization: `Bearer ${token}`,
      'X-Device-Token': secret,
    });

    expect(
      (await signOut(headersOf(first.token, firstDevice.secret))).status,
    ).toBe(204);

    for (const [token, secret] of [
      [first.token, firstDevice.secret],
      [second.token, device.secret],
    ] as const) {
      const answer = await fetch(`${server.baseUrl}/api/v1/auth/me`, {
        headers: headersOf(token, secret),
      });

      expect(answer.status).toBe(401);
    }

    const audit = await testDb.db.auditLog.findFirst({
      where: { entityId: staff.id, action: 'auth.sign_out' },
    });

    expect(audit?.userId).toBe(staff.id);
    expect(audit?.after).not.toContain(first.token);
  });

  it('lets the person sign in again at once, with a token that works', async () => {
    const staff = await createStaff(testDb.db, { branchId });
    const before = (await (
      await post('/auth/pin', pinBody(staff.id, '1234'))
    ).json()) as ISignInResponse;

    await signOut({
      Authorization: `Bearer ${before.token}`,
      'X-Device-Token': device.secret,
    });

    const after = (await (
      await post('/auth/pin', pinBody(staff.id, '1234'))
    ).json()) as ISignInResponse;
    const answer = await fetch(`${server.baseUrl}/api/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${after.token}`,
        'X-Device-Token': device.secret,
      },
    });

    expect(answer.status).toBe(200);
  });

  it('ends a password sign-in too, which needs no device', async () => {
    await createStaff(testDb.db, {
      branchId,
      account: { username: 'signout-owner', password: 'owner-password-1' },
    });

    const session = (await (
      await post('/auth/password', {
        username: 'signout-owner',
        password: 'owner-password-1',
      })
    ).json()) as ISignInResponse;
    const headers = { Authorization: `Bearer ${session.token}` };

    expect(
      (await fetch(`${server.baseUrl}/api/v1/auth/me`, { headers })).status,
    ).toBe(200);
    expect((await signOut(headers)).status).toBe(204);
    expect(
      (await fetch(`${server.baseUrl}/api/v1/auth/me`, { headers })).status,
    ).toBe(401);
  });

  it('needs a sign-in', async () => {
    expect((await signOut({})).status).toBe(401);
  });
});
