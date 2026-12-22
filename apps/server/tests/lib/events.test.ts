import { EVENTS_SINCE_PAGE_SIZE, type ILiveEvent } from '@savora/shared';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  getEventsSince,
  saveAndEmitEvent,
  setEventEmitter,
} from '../../src/lib/events';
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

describe('getEventsSince', () => {
  it('returns only later events of that branch, oldest first', async () => {
    const branchId = await createBranch();
    const otherBranchId = await createBranch();
    const saved: ILiveEvent[] = [];

    for (const entityId of ['one', 'two', 'three']) {
      saved.push(
        await runInTransaction(testDb.db, (tx) =>
          saveAndEmitEvent(tx, buildInput(branchId, entityId)),
        ),
      );
    }
    await runInTransaction(testDb.db, (tx) =>
      saveAndEmitEvent(tx, buildInput(otherBranchId, 'elsewhere')),
    );

    const reply = await getEventsSince(testDb.db, branchId, saved[0]!.seq);

    expect(reply.events.map((event) => event.seq)).toEqual([
      saved[1]!.seq,
      saved[2]!.seq,
    ]);
    expect(reply.hasMore).toBe(false);
    expect(reply.latestSeq).toBe(saved[2]!.seq);
  });

  it('says there is more when the gap is longer than one page', async () => {
    const branchId = await createBranch();

    await testDb.db.event.createMany({
      data: Array.from({ length: EVENTS_SINCE_PAGE_SIZE + 5 }, (_, index) => ({
        branchId,
        type: 'bill.created',
        entity: 'bill',
        entityId: String(index),
        payload: '{}',
      })),
    });

    const reply = await getEventsSince(testDb.db, branchId, 0);

    expect(reply.events).toHaveLength(EVENTS_SINCE_PAGE_SIZE);
    expect(reply.hasMore).toBe(true);
  });

  it('gives latestSeq 0 for a branch with no events', async () => {
    const branchId = await createBranch();

    expect(await getEventsSince(testDb.db, branchId, 0)).toEqual({
      events: [],
      hasMore: false,
      latestSeq: 0,
    });
  });
});
