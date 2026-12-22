import { PERMISSIONS } from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  signInWithPassword,
  signInWithPin,
} from '../../src/modules/auth/auth.service';
import {
  SAMPLE,
  SeedRefusedError,
  seedDevData,
} from '../../src/scripts/seedDevData';
import { testEnv } from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
const secret = testEnv.JWT_SECRET;

beforeAll(async () => {
  testDb = await createTestDb();
  await seedDevData(testDb.db);
});

afterAll(async () => {
  await testDb.cleanup();
});

describe('seedDevData', () => {
  it('lets the cashier, the cook and the owner sign in as the guides say', async () => {
    const cashier = await signInWithPin(testDb.db, secret, {
      staffId: SAMPLE.cashier.staffId,
      pin: SAMPLE.cashier.pin,
    });
    const cook = await signInWithPin(testDb.db, secret, {
      staffId: SAMPLE.cook.staffId,
      pin: SAMPLE.cook.pin,
    });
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
      await signInWithPin(testDb.db, secret, {
        staffId: SAMPLE.cashier.staffId,
        pin: '0000',
      }).catch(() => undefined);
    }

    await expect(
      signInWithPin(testDb.db, secret, {
        staffId: SAMPLE.cashier.staffId,
        pin: SAMPLE.cashier.pin,
      }),
    ).rejects.toMatchObject({ statusCode: 429 });

    await seedDevData(testDb.db);

    const session = await signInWithPin(testDb.db, secret, {
      staffId: SAMPLE.cashier.staffId,
      pin: SAMPLE.cashier.pin,
    });

    expect(session.staff.id).toBe(SAMPLE.cashier.staffId);
    expect(await testDb.db.staff.count()).toBe(3);
    expect(await testDb.db.role.count()).toBe(3);
  });
});

describe('seedDevData on a database with real data', () => {
  let realDb: ITestDb;

  beforeAll(async () => {
    realDb = await createTestDb();
  });

  afterAll(async () => {
    await realDb.cleanup();
  });

  it('refuses, and changes nothing, when a real business exists', async () => {
    await realDb.db.business.create({
      data: { id: crypto.randomUUID(), name: 'Real Restaurant' },
    });

    await expect(seedDevData(realDb.db)).rejects.toBeInstanceOf(
      SeedRefusedError,
    );
    expect(await realDb.db.business.count()).toBe(1);
    expect(await realDb.db.staff.count()).toBe(0);
  });

  it('also refuses when only a real person was added next to the sample', async () => {
    // testDb already holds the sample data; add one person who is not sample
    await testDb.db.staff.create({
      data: {
        id: crypto.randomUUID(),
        branchId: SAMPLE.branchId,
        roleId: SAMPLE.cashier.roleId,
        name: 'Real Person',
        staffCode: 'REAL1',
        pinHash: 'x',
      },
    });

    await expect(seedDevData(testDb.db)).rejects.toThrow(/1 staff/);
  });
});
