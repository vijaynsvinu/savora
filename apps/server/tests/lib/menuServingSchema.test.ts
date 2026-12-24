import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let itemId: string;

beforeAll(async () => {
  testDb = await createTestDb();

  const business = await testDb.db.business.create({
    data: { name: 'Test Hotel' },
  });
  const branch = await testDb.db.branch.create({
    data: { businessId: business.id, name: 'Main', code: 'MAIN' },
  });
  const category = await testDb.db.category.create({
    data: { name: 'Tiffin' },
  });
  const taxRate = await testDb.db.taxRate.create({
    data: { name: 'GST 5%', rateBp: 500 },
  });
  const station = await testDb.db.station.create({
    data: { branchId: branch.id, name: 'Kitchen' },
  });

  itemId = (
    await testDb.db.menuItem.create({
      data: {
        categoryId: category.id,
        taxRateId: taxRate.id,
        stationId: station.id,
        code: 'IDL',
        name: 'Idli',
        foodType: 'veg',
      },
    })
  ).id;
});

afterAll(async () => {
  await testDb.cleanup();
});

describe('serving time tables', () => {
  it('serves a new dish every day', async () => {
    const item = await testDb.db.menuItem.findUniqueOrThrow({
      where: { id: itemId },
    });

    expect(item.servingDays).toBe(127);
  });

  it('keeps the days between 1 and 127, and the food type check', async () => {
    for (const data of [
      { servingDays: 0 },
      { servingDays: 128 },
      { foodType: 'fish' as never },
    ]) {
      await expect(
        testDb.db.menuItem.update({ where: { id: itemId }, data }),
      ).rejects.toThrow();
    }
  });

  it('refuses a time that is not a time of day, or starts and ends together', async () => {
    const base = { itemId, name: 'Lunch', startTime: '12:00' };

    for (const bad of [
      { endTime: '24:00' },
      { endTime: '7:00' },
      { endTime: 'noon!' },
      { endTime: '12:00' },
    ]) {
      await expect(
        testDb.db.itemServingTime.create({ data: { ...base, ...bad } }),
      ).rejects.toThrow();
    }

    await testDb.db.itemServingTime.create({
      data: { ...base, endTime: '15:30' },
    });
    // One row for each place in the list
    await expect(
      testDb.db.itemServingTime.create({
        data: { ...base, endTime: '16:00' },
      }),
    ).rejects.toThrow();
  });
});
