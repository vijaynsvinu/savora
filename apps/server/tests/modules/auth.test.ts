import {
  MAX_WRONG_PINS,
  type IStaffContext,
  type ISignInResponse,
  type TApiErrorBody,
} from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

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
      headers: { Authorization: `Bearer ${signIn.token}` },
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

  it('locks after three wrong passwords, with the same counter as the PIN', async () => {
    const staff = await createStaff(testDb.db, {
      branchId,
      account: { username: 'locked-owner', password: 'a long password' },
    });
    const secret = testEnv.JWT_SECRET;
    const now = new Date('2026-12-22T10:00:00Z');
    const wrong = { username: 'locked-owner', password: 'nope' };

    await signInWithPassword(testDb.db, secret, wrong, now).catch(
      () => undefined,
    );
    await signInWithPin(
      testDb.db,
      secret,
      pinBody(staff.id, '0000'),
      now,
    ).catch(() => undefined);

    await expect(
      signInWithPassword(testDb.db, secret, wrong, now),
    ).rejects.toMatchObject({ statusCode: 429, code: 'auth.pin_locked' });
    await expect(
      signInWithPin(testDb.db, secret, pinBody(staff.id, '1234'), now),
    ).rejects.toMatchObject({ statusCode: 429 });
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
