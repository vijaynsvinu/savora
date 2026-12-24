import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let comboId: string;
let variantId: string;

beforeAll(async () => {
  testDb = await createTestDb();

  const business = await testDb.db.business.create({
    data: { name: 'Test Hotel' },
  });
  const branch = await testDb.db.branch.create({
    data: { businessId: business.id, name: 'Main', code: 'MAIN' },
  });
  const item = {
    categoryId: (await testDb.db.category.create({ data: { name: 'Meals' } }))
      .id,
    taxRateId: (
      await testDb.db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
    ).id,
    stationId: (
      await testDb.db.station.create({
        data: { branchId: branch.id, name: 'Kitchen' },
      })
    ).id,
    foodType: 'veg' as const,
  };

  comboId = (
    await testDb.db.menuItem.create({
      data: { ...item, code: 'THL', name: 'Thali', isCombo: true },
    })
  ).id;

  const dish = await testDb.db.menuItem.create({
    data: { ...item, code: 'IDL', name: 'Idli' },
  });

  variantId = (
    await testDb.db.itemVariant.create({
      data: { itemId: dish.id, name: 'Regular', pricePaise: 4000 },
    })
  ).id;
});

afterAll(async () => {
  await testDb.cleanup();
});

describe('combo tables', () => {
  it('puts a new item on sale', async () => {
    const combo = await testDb.db.menuItem.findUniqueOrThrow({
      where: { id: comboId },
    });

    expect(combo.isOnSale).toBe(true);
  });

  it('keeps the food type check after the new column', async () => {
    await expect(
      testDb.db.menuItem.update({
        where: { id: comboId },
        data: { foodType: 'fish' as never },
      }),
    ).rejects.toThrow();
  });

  it('refuses a part with no quantity, and the same dish as a part twice', async () => {
    await expect(
      testDb.db.comboComponent.create({
        data: { comboItemId: comboId, variantId, quantity: 0 },
      }),
    ).rejects.toThrow();
    await testDb.db.comboComponent.create({
      data: { comboItemId: comboId, variantId, quantity: 1 },
    });
    await expect(
      testDb.db.comboComponent.create({
        data: { comboItemId: comboId, variantId, quantity: 1 },
      }),
    ).rejects.toThrow();
  });

  it('keeps the pick rules of a group and refuses a negative extra charge', async () => {
    const base = { comboItemId: comboId, name: 'Drink' };
    const group = await testDb.db.comboChoiceGroup.create({
      data: { ...base, minPick: 0, maxPick: 1 },
    });

    for (const bad of [
      { minPick: -1, maxPick: 1 },
      { minPick: 0, maxPick: 0 },
      { minPick: 2, maxPick: 1 },
    ]) {
      await expect(
        testDb.db.comboChoiceGroup.create({ data: { ...base, ...bad } }),
      ).rejects.toThrow();
    }

    await expect(
      testDb.db.comboChoiceOption.create({
        data: { groupId: group.id, variantId, extraPricePaise: -1 },
      }),
    ).rejects.toThrow();
  });
});
