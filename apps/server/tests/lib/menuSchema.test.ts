import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let categoryId: string;
let taxRateId: string;
let stationId: string;

beforeAll(async () => {
  testDb = await createTestDb();

  const business = await testDb.db.business.create({
    data: { name: 'Test Hotel' },
  });
  const branch = await testDb.db.branch.create({
    data: {
      businessId: business.id,
      name: 'Main',
      code: 'MAIN',
      isMain: true,
    },
  });

  categoryId = (await testDb.db.category.create({ data: { name: 'Tiffin' } }))
    .id;
  taxRateId = (
    await testDb.db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
  ).id;
  stationId = (
    await testDb.db.station.create({
      data: { branchId: branch.id, name: 'Main kitchen' },
    })
  ).id;
});

afterAll(async () => {
  await testDb.cleanup();
});

function newItem(code: string, foodType: 'veg' | 'non_veg' | 'egg' = 'veg') {
  return {
    categoryId,
    taxRateId,
    stationId,
    code,
    name: `Dish ${code}`,
    foodType,
  };
}

describe('menu tables', () => {
  it('gives every row a uuid id, the three time columns, and no combo mark', async () => {
    const item = await testDb.db.menuItem.create({ data: newItem('IDL') });

    expect(item.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(item.createdAt).toBeInstanceOf(Date);
    expect(item.deletedAt).toBeNull();
    expect(item.isCombo).toBe(false);
    expect(item.description).toBeNull();
    expect(item.photoPath).toBeNull();
  });

  it('nests categories, and keeps a parent that still has children', async () => {
    const parent = await testDb.db.category.create({ data: { name: 'Meals' } });
    const child = await testDb.db.category.create({
      data: { name: 'Thali', parentId: parent.id, colour: '#1F7A4D' },
    });

    expect(child.parentId).toBe(parent.id);
    expect(child.sortOrder).toBe(0);

    await expect(
      testDb.db.category.delete({ where: { id: parent.id } }),
    ).rejects.toThrow();
  });

  it('keeps variants with their item, with the default one marked', async () => {
    const item = await testDb.db.menuItem.create({ data: newItem('DOS') });

    await testDb.db.itemVariant.createMany({
      data: [
        {
          itemId: item.id,
          name: 'Regular',
          pricePaise: 6000,
          isDefault: true,
        },
        { itemId: item.id, name: 'Large', pricePaise: 9000, sortOrder: 1 },
      ],
    });

    const variants = await testDb.db.itemVariant.findMany({
      where: { itemId: item.id },
      orderBy: { sortOrder: 'asc' },
    });

    expect(variants.map((v) => [v.name, v.pricePaise, v.isDefault])).toEqual([
      ['Regular', 6000, true],
      ['Large', 9000, false],
    ]);
  });

  it('refuses an item that points to a missing category, tax rate or station', async () => {
    for (const bad of [
      { categoryId: 'missing' },
      { taxRateId: 'missing' },
      { stationId: 'missing' },
    ]) {
      await expect(
        testDb.db.menuItem.create({ data: { ...newItem('BAD'), ...bad } }),
      ).rejects.toThrow();
    }
  });

  it('refuses a variant of a missing item', async () => {
    await expect(
      testDb.db.itemVariant.create({
        data: { itemId: 'missing', name: 'Regular', pricePaise: 100 },
      }),
    ).rejects.toThrow();
  });

  it('keeps one translation for each owner, field and language', async () => {
    const item = await testDb.db.menuItem.create({ data: newItem('PON') });
    const data = {
      entity: 'menu_item',
      entityId: item.id,
      field: 'name',
      language: 'ta',
      value: 'பொங்கல்',
    };

    await testDb.db.translation.create({ data });

    await expect(testDb.db.translation.create({ data })).rejects.toThrow();
    // Another language or another field is a different row
    await testDb.db.translation.create({ data: { ...data, language: 'hi' } });
    await testDb.db.translation.create({
      data: { ...data, field: 'description' },
    });
  });
});

describe('CHECK on the menu tables, after all migrations', () => {
  async function insertRaw(sql: string) {
    return testDb.db.$executeRawUnsafe(sql);
  }

  it('refuses a food type outside veg, non_veg and egg', async () => {
    await expect(
      insertRaw(
        `INSERT INTO "MenuItem" ("id","updatedAt","categoryId","taxRateId","stationId","code","name","foodType") VALUES ('m1', 0, '${categoryId}', '${taxRateId}', '${stationId}', 'X', 'X', 'nonveg')`,
      ),
    ).rejects.toThrow(/CHECK/i);
  });

  it('refuses a negative price', async () => {
    const item = await testDb.db.menuItem.create({ data: newItem('NEG') });

    await expect(
      insertRaw(
        `INSERT INTO "ItemVariant" ("id","updatedAt","itemId","name","pricePaise") VALUES ('v1', 0, '${item.id}', 'Regular', -1)`,
      ),
    ).rejects.toThrow(/CHECK/i);
  });

  it('refuses a negative sort order on a category and a variant', async () => {
    const item = await testDb.db.menuItem.create({ data: newItem('ORD') });

    await expect(
      insertRaw(
        `INSERT INTO "Category" ("id","updatedAt","name","sortOrder") VALUES ('c1', 0, 'X', -1)`,
      ),
    ).rejects.toThrow(/CHECK/i);
    await expect(
      insertRaw(
        `INSERT INTO "ItemVariant" ("id","updatedAt","itemId","name","pricePaise","sortOrder") VALUES ('v2', 0, '${item.id}', 'Regular', 1, -1)`,
      ),
    ).rejects.toThrow(/CHECK/i);
  });
});
