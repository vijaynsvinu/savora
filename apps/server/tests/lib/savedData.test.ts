import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { runInTransaction, type TTx } from '../../src/lib/transaction';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(async () => {
  await testDb.db.business.deleteMany();
});

/** Starts a change and holds it open until `end` says whether it is saved. */
async function openChange(work: (tx: TTx) => Promise<unknown>) {
  let end: (save: boolean) => void = () => {};
  let ready: () => void = () => {};
  const isReady = new Promise<void>((resolve) => (ready = resolve));
  const done = runInTransaction(testDb.db, async (tx) => {
    await work(tx);
    ready();

    if (!(await new Promise<boolean>((resolve) => (end = resolve)))) {
      throw new Error('rolled back');
    }
  }).catch(() => {});

  await isReady;

  return async (save: boolean) => {
    end(save);
    await done;
  };
}

const addBusiness = (tx: TTx, name: string) =>
  tx.business.create({ data: { name } });

const names = async () =>
  (await testDb.db.business.findMany({ orderBy: { name: 'asc' } })).map(
    (row) => row.name,
  );

describe('while a change is being saved', () => {
  it('a read does not wait, and sees only what is saved', async () => {
    const end = await openChange((tx) => addBusiness(tx, 'Unsaved'));

    expect(await names()).toEqual([]);

    await end(true);
    expect(await names()).toEqual(['Unsaved']);
  });

  it('the change reads back its own rows', async () => {
    let inside = 0;
    const end = await openChange(async (tx) => {
      await addBusiness(tx, 'Mine');
      inside = await tx.business.count();
    });

    expect(inside).toBe(1);
    await end(false);
  });

  it('another write waits its turn, and is kept when the change rolls back', async () => {
    const end = await openChange((tx) => addBusiness(tx, 'Rolled back'));
    let isSaved = false;
    const other = testDb.db.business
      .create({ data: { name: 'Someone else' } })
      .then(() => (isSaved = true));

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(isSaved).toBe(false);

    await end(false);
    await other;
    expect(await names()).toEqual(['Someone else']);
  });

  it('a change queued for longer than 2 seconds still goes through', async () => {
    const end = await openChange((tx) => addBusiness(tx, 'First'));
    const second = runInTransaction(testDb.db, (tx) =>
      addBusiness(tx, 'Second'),
    );

    await new Promise((resolve) => setTimeout(resolve, 2500));
    await end(true);
    await second;

    expect(await names()).toEqual(['First', 'Second']);
  }, 15_000);

  it('a write never joins a transaction that was left open', async () => {
    // What a failed COMMIT would leave behind
    await testDb.db.$executeRawUnsafe('BEGIN');
    await testDb.db.business.create({ data: { name: 'Kept' } });

    expect(await names()).toEqual(['Kept']);
  });

  it('other changes queue, and each is saved or not on its own', async () => {
    const end = await openChange((tx) => addBusiness(tx, 'First'));
    const second = runInTransaction(testDb.db, (tx) =>
      addBusiness(tx, 'Second'),
    );

    await end(false);
    await second;

    expect(await names()).toEqual(['Second']);
  });
});
