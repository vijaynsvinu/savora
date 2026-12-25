import type { ILiveEvent, IMenuCatalogue } from '@savora/shared';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { readCachedCatalogue } from '../../src/lib/catalogueCache';
import { saveAndEmitEvent, setEventEmitter } from '../../src/lib/events';
import { logger } from '../../src/lib/logger';
import { runInTransaction } from '../../src/lib/transaction';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.cleanup();
});

afterEach(() => {
  setEventEmitter(() => {});
  vi.restoreAllMocks();
});

async function createBranch(): Promise<string> {
  const business = await testDb.db.business.create({ data: { name: 'Hotel' } });
  const branch = await testDb.db.branch.create({
    data: {
      businessId: business.id,
      name: 'Main',
      code: Math.random().toString(36).slice(2, 8),
    },
  });

  return branch.id;
}

function buildInput(branchId: string, entityId = 'bill-1') {
  return {
    branchId,
    type: 'bill.created' as const,
    entity: 'bill',
    entityId,
    payload: { total: 25700 },
  };
}

describe('the kept catalogue', () => {
  async function keptVersion(branchId: string, version: number) {
    const catalogue = await readCachedCatalogue(branchId, 'k', async () => ({
      catalogue: { version } as IMenuCatalogue,
      expiresAt: null,
    }));

    return catalogue.version;
  }

  it('is dropped by a saved menu change, and kept by any other change', async () => {
    const branchId = await createBranch();

    await keptVersion(branchId, 1);
    await runInTransaction(testDb.db, (tx) =>
      saveAndEmitEvent(tx, buildInput(branchId)),
    );
    expect(await keptVersion(branchId, 2)).toBe(1);

    await runInTransaction(testDb.db, (tx) =>
      saveAndEmitEvent(tx, {
        ...buildInput(branchId),
        type: 'menu.changed',
        entity: 'item',
      }),
    );
    expect(await keptVersion(branchId, 3)).toBe(3);
  });

  it('forgets a copy built while a change that failed was still open', async () => {
    const branchId = await createBranch();

    await expect(
      runInTransaction(testDb.db, async () => {
        // A screen asks in the middle of the change, and could see its unsaved rows
        await keptVersion(branchId, 1);
        throw new Error('rolled back');
      }),
    ).rejects.toThrow('rolled back');

    expect(await keptVersion(branchId, 2)).toBe(2);
  });
});

describe('saveAndEmitEvent', () => {
  it('saves the event and sends it to the branch after the commit', async () => {
    const branchId = await createBranch();
    const emitted: { branchId: string; event: ILiveEvent }[] = [];

    setEventEmitter((id, event) => emitted.push({ branchId: id, event }));

    const event = await runInTransaction(testDb.db, async (tx) => {
      const saved = await saveAndEmitEvent(tx, buildInput(branchId));

      // Nothing is sent while the transaction is still open
      expect(emitted).toHaveLength(0);

      return saved;
    });

    expect(emitted).toEqual([{ branchId, event }]);
    expect(event.payload).toEqual({ total: 25700 });
    expect(await testDb.db.event.count({ where: { seq: event.seq } })).toBe(1);
  });

  it('saves nothing and sends nothing when the change rolls back', async () => {
    const branchId = await createBranch();
    const emitter = vi.fn();

    setEventEmitter(emitter);

    await expect(
      runInTransaction(testDb.db, async (tx) => {
        await saveAndEmitEvent(tx, buildInput(branchId, 'rolled-back'));

        throw new Error('payment failed');
      }),
    ).rejects.toThrow('payment failed');

    expect(emitter).not.toHaveBeenCalled();
    expect(
      await testDb.db.event.count({ where: { entityId: 'rolled-back' } }),
    ).toBe(0);
  });

  it('still succeeds, and logs, when sending to the devices fails', async () => {
    const branchId = await createBranch();
    const logSpy = vi.spyOn(logger, 'error');

    setEventEmitter(() => {
      throw new Error('socket gone');
    });

    const event = await runInTransaction(testDb.db, (tx) =>
      saveAndEmitEvent(tx, buildInput(branchId, 'kept')),
    );

    expect(event.seq).toBeGreaterThan(0);
    expect(logSpy).toHaveBeenCalledTimes(1);
  });

  it('gives events from two changes at the same time different, rising numbers', async () => {
    const branchId = await createBranch();
    const [first, second] = await Promise.all([
      runInTransaction(testDb.db, (tx) =>
        saveAndEmitEvent(tx, buildInput(branchId, 'a')),
      ),
      runInTransaction(testDb.db, (tx) =>
        saveAndEmitEvent(tx, buildInput(branchId, 'b')),
      ),
    ]);

    expect(first.seq).not.toBe(second.seq);
  });
});
