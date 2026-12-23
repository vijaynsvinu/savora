import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let branchId: string;
let variantId: string;
let itemId: string;

beforeAll(async () => {
  testDb = await createTestDb();

  const business = await testDb.db.business.create({
    data: { name: 'Test Hotel' },
  });

  branchId = (
    await testDb.db.branch.create({
      data: { businessId: business.id, name: 'Main', code: 'MAIN' },
    })
  ).id;

  const category = await testDb.db.category.create({
    data: { name: 'Tiffin' },
  });
  const taxRate = await testDb.db.taxRate.create({
    data: { name: 'GST 5%', rateBp: 500 },
  });
  const station = await testDb.db.station.create({
    data: { branchId, name: 'Kitchen' },
  });
  const item = await testDb.db.menuItem.create({
    data: {
      categoryId: category.id,
      taxRateId: taxRate.id,
      stationId: station.id,
      code: 'IDL',
      name: 'Idli',
      foodType: 'veg',
    },
  });

  itemId = item.id;
  variantId = (
    await testDb.db.itemVariant.create({
      data: { itemId, name: 'Regular', pricePaise: 4000, isDefault: true },
    })
  ).id;
});

afterAll(async () => {
  await testDb.cleanup();
});

describe('add-on tables', () => {
  it('keeps the pick rules of a group', async () => {
    const ok = await testDb.db.addonGroup.create({
      data: { name: 'Extras', minPick: 0, maxPick: 3 },
    });

    expect(ok.id).toMatch(/^[0-9a-f-]{36}$/);

    for (const bad of [
      { minPick: -1, maxPick: 2 },
      { minPick: 0, maxPick: 0 },
      { minPick: 3, maxPick: 2 },
    ]) {
      await expect(
        testDb.db.addonGroup.create({ data: { name: 'Bad', ...bad } }),
      ).rejects.toThrow();
    }
  });

  it('refuses a negative add-on price, and an add-on of a missing group', async () => {
    const group = await testDb.db.addonGroup.create({
      data: { name: 'Sides', minPick: 0, maxPick: 1 },
    });

    await expect(
      testDb.db.addon.create({
        data: { groupId: group.id, name: 'Papad', pricePaise: -1 },
      }),
    ).rejects.toThrow();
    await expect(
      testDb.db.addon.create({
        data: { groupId: 'missing', name: 'Papad', pricePaise: 100 },
      }),
    ).rejects.toThrow();
  });

  it('offers a group on a dish only once', async () => {
    const group = await testDb.db.addonGroup.create({
      data: { name: 'Once', minPick: 0, maxPick: 1 },
    });
    const data = { itemId, groupId: group.id };

    await testDb.db.itemAddonGroup.create({ data });

    await expect(testDb.db.itemAddonGroup.create({ data })).rejects.toThrow();
  });
});

describe('price and branch tables', () => {
  it('wants a branch or an order type on a price, and a real order type', async () => {
    await testDb.db.priceOverride.create({
      data: { variantId, orderType: 'parcel', pricePaise: 3500 },
    });
    await testDb.db.priceOverride.create({
      data: { variantId, branchId, pricePaise: 3800 },
    });

    for (const bad of [
      { pricePaise: 3000 }, // neither: that is the size's own price
      { orderType: 'flying', pricePaise: 3000 },
      { orderType: 'parcel', pricePaise: -1 },
    ]) {
      await expect(
        testDb.db.priceOverride.create({ data: { variantId, ...bad } }),
      ).rejects.toThrow();
    }
  });

  it('keeps one row for each branch and dish, available and shown unless set', async () => {
    const row = await testDb.db.branchItem.create({
      data: { branchId, itemId },
    });

    expect(row).toMatchObject({
      isAvailable: true,
      isHidden: false,
      unavailableUntil: null,
    });
    await expect(
      testDb.db.branchItem.create({ data: { branchId, itemId } }),
    ).rejects.toThrow();
  });
});
