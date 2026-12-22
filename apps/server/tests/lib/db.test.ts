import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.cleanup();
});

async function createBranch() {
  const business = await testDb.db.business.create({
    data: { name: 'Test Hotel' },
  });

  return testDb.db.branch.create({
    data: {
      businessId: business.id,
      name: 'Main',
      code: `B${Math.random().toString(36).slice(2, 8)}`,
      isMain: true,
    },
  });
}

describe('createDb', () => {
  it('turns on WAL and foreign keys', async () => {
    const [journal] = await testDb.db.$queryRawUnsafe<
      { journal_mode: string }[]
    >('PRAGMA journal_mode');
    const [foreignKeys] = await testDb.db.$queryRawUnsafe<
      { foreign_keys: number | bigint }[]
    >('PRAGMA foreign_keys');

    expect(journal?.journal_mode).toBe('wal');
    expect(Number(foreignKeys?.foreign_keys)).toBe(1);
  });

  it('gives every row a uuid id and the three time columns', async () => {
    const branch = await createBranch();

    expect(branch.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(branch.createdAt).toBeInstanceOf(Date);
    expect(branch.updatedAt).toBeInstanceOf(Date);
    expect(branch.deletedAt).toBeNull();
  });
});

describe('rules in the tables', () => {
  it('refuses a branch row that points to no business', async () => {
    await expect(
      testDb.db.branch.create({
        data: { businessId: 'missing', name: 'X', code: 'X' },
      }),
    ).rejects.toThrow();
  });

  it('keeps branch codes unique inside one business', async () => {
    const branch = await createBranch();

    await expect(
      testDb.db.branch.create({
        data: {
          businessId: branch.businessId,
          name: 'Again',
          code: branch.code,
        },
      }),
    ).rejects.toThrow();
  });

  it('refuses a value outside an enum-like column', async () => {
    const branch = await createBranch();

    await expect(
      testDb.db.$executeRawUnsafe(
        `INSERT INTO "Device" ("id","updatedAt","branchId","name","platform","status") VALUES ('d1', 0, '${branch.id}', 'Phone', 'android', 'flying')`,
      ),
    ).rejects.toThrow(/CHECK/i);
  });

  it('starts a device as pending', async () => {
    const branch = await createBranch();
    const device = await testDb.db.device.create({
      data: { branchId: branch.id, name: 'Counter 1', platform: 'web' },
    });

    expect(device.status).toBe('pending');
  });

  it('numbers events upwards for every branch', async () => {
    const branch = await createBranch();
    const first = await testDb.db.event.create({
      data: {
        branchId: branch.id,
        type: 'bill.created',
        entity: 'bill',
        entityId: 'b1',
        payload: '{}',
      },
    });
    const second = await testDb.db.event.create({
      data: {
        branchId: branch.id,
        type: 'bill.item_added',
        entity: 'bill',
        entityId: 'b1',
        payload: '{}',
      },
    });

    expect(second.seq).toBeGreaterThan(first.seq);
  });

  it('keeps one number counter per branch, series and period', async () => {
    const branch = await createBranch();
    const data = {
      branchId: branch.id,
      series: 'bill',
      periodKey: '2026-27',
    } as const;

    await testDb.db.numberSequence.create({ data });

    await expect(testDb.db.numberSequence.create({ data })).rejects.toThrow();
  });
});

describe('links from the ER diagram', () => {
  it('links an event to its device and refuses an unknown device', async () => {
    const branch = await createBranch();
    const data = {
      branchId: branch.id,
      type: 'bill.created',
      entity: 'bill',
      entityId: 'b1',
      payload: '{}',
    };

    await expect(
      testDb.db.event.create({ data: { ...data, deviceId: 'missing' } }),
    ).rejects.toThrow();

    const device = await testDb.db.device.create({
      data: { branchId: branch.id, name: 'Phone', platform: 'android' },
    });
    const event = await testDb.db.event.create({
      data: { ...data, deviceId: device.id },
    });

    expect(event.deviceId).toBe(device.id);
  });

  it('stores a tax rate in basis points', async () => {
    const rate = await testDb.db.taxRate.create({
      data: { name: 'GST 5%', rateBp: 500 },
    });

    expect(rate.rateBp).toBe(500);
  });
});
