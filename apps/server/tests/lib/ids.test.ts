import { isUuid } from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.cleanup();
});

describe('ids the database makes', () => {
  it('are version 7 uuids that sort in the order the rows were made', async () => {
    const ids: string[] = [];

    for (let number = 0; number < 200; number += 1) {
      const business = await testDb.db.business.create({
        data: { name: `Business ${number}` },
      });

      ids.push(business.id);
    }

    for (const id of ids) {
      expect(isUuid(id)).toBe(true);
      expect(id[14]).toBe('7');
    }

    expect([...ids].sort()).toEqual(ids);

    const byId = await testDb.db.business.findMany({ orderBy: { id: 'asc' } });

    expect(byId.map((business) => business.id)).toEqual(ids);
  });
});
