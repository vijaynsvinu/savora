import { newId } from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getCatalogue } from '../../src/modules/menu/catalogue.service';
import { listMenuItems } from '../../src/modules/menu/menuItems.service';
import { createBranch } from '../helpers/seed';
import { createTestDb, type ITestDb } from '../helpers/testDb';

// Prisma takes SQLite to allow 999 values in one statement unless it is told otherwise, and reading
// a menu with more dishes than that, with their sizes, then fails
const DISHES = 1200;

let testDb: ITestDb;
let branchId: string;

beforeAll(async () => {
  testDb = await createTestDb();

  const db = testDb.db;

  branchId = await createBranch(db);

  const taxRate = await db.taxRate.create({
    data: { name: 'GST 5%', rateBp: 500 },
  });
  const station = await db.station.create({
    data: { branchId, name: 'Kitchen' },
  });
  const category = await db.category.create({ data: { name: 'Tiffin' } });
  const ids = Array.from({ length: DISHES }, () => newId());

  await db.menuItem.createMany({
    data: ids.map((id, index) => ({
      id,
      categoryId: category.id,
      taxRateId: taxRate.id,
      stationId: station.id,
      code: `D${index}`,
      name: `Dish ${index}`,
      foodType: 'veg' as const,
    })),
  });
  await db.itemVariant.createMany({
    data: ids.map((itemId) => ({
      itemId,
      name: 'Regular',
      pricePaise: 1000,
      isDefault: true,
    })),
  });
});

afterAll(async () => {
  await testDb.cleanup();
});

describe('a menu with more dishes than 999', () => {
  it('is listed', async () => {
    const rows = await listMenuItems(testDb.db, {});

    expect(rows).toHaveLength(DISHES);
    expect(rows.every((row) => row.pricePaise === 1000)).toBe(true);
  });

  it('is read as the catalogue', async () => {
    const catalogue = await getCatalogue(testDb.db, branchId, 'table', 'en');

    expect(catalogue.items).toHaveLength(DISHES);
    expect(catalogue.items.every((i) => i.variants.length === 1)).toBe(true);
  });
});
