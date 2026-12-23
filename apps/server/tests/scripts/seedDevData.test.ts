import { newId, PERMISSIONS } from '@savora/shared';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import {
  signInWithPassword,
  signInWithPin,
} from '../../src/modules/auth/auth.service';
import {
  SAMPLE,
  SeedRefusedError,
  seedDevData,
} from '../../src/scripts/seedDevData';
import { hashSecret } from '../../src/lib/passwords';
import { testEnv } from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;

const sampleDevice = {
  id: SAMPLE.device.id,
  branchId: SAMPLE.branchId,
  name: SAMPLE.device.name,
  kind: 'counter',
  status: 'approved',
} as const;
const secret = testEnv.JWT_SECRET;

beforeAll(async () => {
  testDb = await createTestDb();
  await seedDevData(testDb.db);
});

afterAll(async () => {
  await testDb.cleanup();
});

describe('seedDevData', () => {
  it('marks the sample restaurant as already set up, so it asks for no setup code', async () => {
    const business = await testDb.db.business.findUniqueOrThrow({
      where: { id: SAMPLE.businessId },
    });

    expect(business.setupDoneAt).not.toBeNull();
  });

  it('lets the cashier, the cook and the owner sign in as the guides say', async () => {
    const cashier = await signInWithPin(
      testDb.db,
      secret,
      {
        staffId: SAMPLE.cashier.staffId,
        pin: SAMPLE.cashier.pin,
      },
      sampleDevice,
    );
    const cook = await signInWithPin(
      testDb.db,
      secret,
      {
        staffId: SAMPLE.cook.staffId,
        pin: SAMPLE.cook.pin,
      },
      sampleDevice,
    );
    const owner = await signInWithPassword(testDb.db, secret, {
      username: SAMPLE.owner.username,
      password: SAMPLE.owner.password,
    });

    expect(cashier.permissions).toContain('payment.take');
    expect(cashier.permissions).not.toContain('role.manage');
    expect(cook.permissions).toEqual([
      'dish.availability',
      'kot.update',
      'kot.view',
    ]);
    expect(owner.permissions).toEqual([...PERMISSIONS].sort());
  });

  it('can run again, and puts a locked person back to normal', async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await signInWithPin(
        testDb.db,
        secret,
        {
          staffId: SAMPLE.cashier.staffId,
          pin: '0000',
        },
        sampleDevice,
      ).catch(() => undefined);
    }

    await expect(
      signInWithPin(
        testDb.db,
        secret,
        {
          staffId: SAMPLE.cashier.staffId,
          pin: SAMPLE.cashier.pin,
        },
        sampleDevice,
      ),
    ).rejects.toMatchObject({ statusCode: 429 });

    await seedDevData(testDb.db);

    const session = await signInWithPin(
      testDb.db,
      secret,
      {
        staffId: SAMPLE.cashier.staffId,
        pin: SAMPLE.cashier.pin,
      },
      sampleDevice,
    );

    expect(session.staff.id).toBe(SAMPLE.cashier.staffId);
    expect(await testDb.db.staff.count()).toBe(3);
    expect(await testDb.db.role.count()).toBe(3);
  });
});

describe('seedDevData on a database with real data', () => {
  let realDb: ITestDb;

  beforeEach(async () => {
    realDb = await createTestDb();
  });

  afterEach(async () => {
    await realDb.cleanup();
  });

  it('refuses, and changes nothing, when a real business exists', async () => {
    await realDb.db.business.create({
      data: { id: newId(), name: 'Real Restaurant' },
    });

    await expect(seedDevData(realDb.db)).rejects.toBeInstanceOf(
      SeedRefusedError,
    );
    expect(await realDb.db.business.count()).toBe(1);
    expect(await realDb.db.staff.count()).toBe(0);
  });

  it('refuses when a real person was added next to the sample', async () => {
    await seedDevData(realDb.db);
    await realDb.db.staff.create({
      data: {
        id: newId(),
        branchId: SAMPLE.branchId,
        roleId: SAMPLE.cashier.roleId,
        name: 'Real Person',
        staffCode: 'REAL1',
      },
    });

    await expect(seedDevData(realDb.db)).rejects.toThrow(/1 staff/);
  });

  it('refuses when the sample owner password was changed, and keeps the new one', async () => {
    await seedDevData(realDb.db);
    const newHash = await hashSecret('a-real-owner-password');
    await realDb.db.userAccount.update({
      where: { staffId: SAMPLE.owner.staffId },
      data: { passwordHash: newHash },
    });

    await expect(seedDevData(realDb.db)).rejects.toThrow(/password.*changed/);

    const account = await realDb.db.userAccount.findUnique({
      where: { staffId: SAMPLE.owner.staffId },
    });

    expect(account?.passwordHash).toBe(newHash);
  });

  it('refuses when a sample PIN was changed, and keeps the new one', async () => {
    await seedDevData(realDb.db);
    const newHash = await hashSecret('9999');
    await realDb.db.staff.update({
      where: { id: SAMPLE.cashier.staffId },
      data: { pinHash: newHash },
    });

    await expect(seedDevData(realDb.db)).rejects.toThrow(/PIN.*changed/);

    const staff = await realDb.db.staff.findUnique({
      where: { id: SAMPLE.cashier.staffId },
    });

    expect(staff?.pinHash).toBe(newHash);
  });

  it('refuses when another sign-in account exists', async () => {
    await seedDevData(realDb.db);
    await realDb.db.userAccount.create({
      data: {
        id: newId(),
        staffId: SAMPLE.cashier.staffId,
        username: 'asha',
        passwordHash: await hashSecret('another-password'),
      },
    });

    await expect(seedDevData(realDb.db)).rejects.toThrow(/1 sign-in account/);
  });
});

describe('the sample counter device', () => {
  it('is approved, and put back as approved when it was blocked', async () => {
    const db = testDb.db;

    expect(
      (await db.device.findUniqueOrThrow({ where: { id: SAMPLE.device.id } }))
        .status,
    ).toBe('approved');

    await db.device.update({
      where: { id: SAMPLE.device.id },
      data: { status: 'blocked' },
    });
    await seedDevData(db);

    expect(
      (await db.device.findUniqueOrThrow({ where: { id: SAMPLE.device.id } }))
        .status,
    ).toBe('approved');
  });
});

describe('seedDevData after a sample person or role was removed', () => {
  let realDb: ITestDb;

  beforeEach(async () => {
    realDb = await createTestDb();
    await seedDevData(realDb.db);
  });

  afterEach(async () => {
    await realDb.cleanup();
  });

  it('refuses when a sample person was removed, and does not bring them back', async () => {
    await realDb.db.staff.update({
      where: { id: SAMPLE.cashier.staffId },
      data: { deletedAt: new Date() },
    });

    await expect(seedDevData(realDb.db)).rejects.toThrow(
      /removed or switched off/,
    );

    const staff = await realDb.db.staff.findUniqueOrThrow({
      where: { id: SAMPLE.cashier.staffId },
    });

    expect(staff.deletedAt).not.toBeNull();
  });

  it('refuses when a sample person was switched off', async () => {
    await realDb.db.staff.update({
      where: { id: SAMPLE.cook.staffId },
      data: { status: 'inactive' },
    });

    await expect(seedDevData(realDb.db)).rejects.toThrow(/switched off/);
  });

  it('refuses when a sample role was removed', async () => {
    await realDb.db.role.update({
      where: { id: SAMPLE.cook.roleId },
      data: { deletedAt: new Date() },
    });

    await expect(seedDevData(realDb.db)).rejects.toThrow(
      /role that was removed/,
    );
  });
});
