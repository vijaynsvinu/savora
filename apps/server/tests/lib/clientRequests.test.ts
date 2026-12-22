import { newId } from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { runOnce } from '../../src/lib/clientRequests';
import type { TTx } from '../../src/lib/transaction';
import { createBranch } from '../helpers/seed';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let branchId: string;

beforeAll(async () => {
  testDb = await createTestDb();
  branchId = await createBranch(testDb.db);
});

afterAll(async () => {
  await testDb.cleanup();
});

// Stands in for a real change, like making KOTs: writes a row so a rollback can be seen
function makeWork(answer: { kotNo: string }) {
  return vi.fn(async (tx: TTx) => {
    await tx.auditLog.create({
      data: {
        branchId,
        entity: 'kot',
        entityId: answer.kotNo,
        action: 'kot.send',
      },
    });

    return answer;
  });
}

async function countAuditRows(entityId: string): Promise<number> {
  return testDb.db.auditLog.count({ where: { entityId } });
}

describe('runOnce (safe resends, rule 3 in clashes-and-failures)', () => {
  it('runs the change the first time and says it is new', async () => {
    const work = makeWork({ kotNo: 'K-1' });
    const request = {
      id: newId(),
      branchId,
      kind: 'kot.send',
      body: { lines: 1 },
    };

    const first = await runOnce(testDb.db, request, work);

    expect(first).toEqual({ result: { kotNo: 'K-1' }, isRepeat: false });
    expect(work).toHaveBeenCalledTimes(1);
    expect(await countAuditRows('K-1')).toBe(1);
  });

  it('answers a resend with the saved answer and writes nothing (PM-01)', async () => {
    const request = {
      id: newId(),
      branchId,
      kind: 'kot.send',
      body: { lines: 1 },
    };

    await runOnce(testDb.db, request, makeWork({ kotNo: 'K-2' }));

    const resendWork = makeWork({ kotNo: 'K-2-again' });
    const resend = await runOnce(testDb.db, request, resendWork);

    expect(resend).toEqual({ result: { kotNo: 'K-2' }, isRepeat: true });
    expect(resendWork).not.toHaveBeenCalled();
    expect(await countAuditRows('K-2-again')).toBe(0);
  });

  it('does the change once when two copies arrive at the same moment', async () => {
    const request = {
      id: newId(),
      branchId,
      kind: 'kot.send',
      body: { lines: 1 },
    };
    const work = makeWork({ kotNo: 'K-3' });

    const answers = await Promise.all([
      runOnce(testDb.db, request, work),
      runOnce(testDb.db, request, work),
    ]);

    expect(work).toHaveBeenCalledTimes(1);
    expect(answers.map((answer) => answer.result)).toEqual([
      { kotNo: 'K-3' },
      { kotNo: 'K-3' },
    ]);
    expect(answers.filter((answer) => answer.isRepeat)).toHaveLength(1);
    expect(await countAuditRows('K-3')).toBe(1);
  });

  it('saves nothing when the change fails, so the device can send again', async () => {
    const request = {
      id: newId(),
      branchId,
      kind: 'kot.send',
      body: { lines: 1 },
    };
    const failing = vi.fn(async (tx: TTx) => {
      await tx.auditLog.create({
        data: { branchId, entity: 'kot', entityId: 'K-4', action: 'kot.send' },
      });

      throw new Error('printer table missing');
    });

    await expect(runOnce(testDb.db, request, failing)).rejects.toThrow(
      'printer table missing',
    );
    expect(await countAuditRows('K-4')).toBe(0);

    const retry = await runOnce(testDb.db, request, makeWork({ kotNo: 'K-4' }));

    expect(retry.isRepeat).toBe(false);
  });

  it('gives the first call and a resend the same JSON shape, and saves null for no answer', async () => {
    const request = {
      id: newId(),
      branchId,
      kind: 'kot.send',
      body: { lines: 1 },
    };
    const sentAt = new Date('2026-12-22T10:00:00Z');

    const first = await runOnce(testDb.db, request, async () => ({ sentAt }));
    const resend = await runOnce(testDb.db, request, async () => ({ sentAt }));

    expect(first.result).toEqual({ sentAt: '2026-12-22T10:00:00.000Z' });
    expect(resend.result).toEqual(first.result);

    const empty = await runOnce(
      testDb.db,
      { id: newId(), branchId, kind: 'order.line_cancel', body: null },
      async () => undefined,
    );

    expect(empty).toEqual({ result: null, isRepeat: false });
  });

  it('refuses the same id with a different body, so a second change is never dropped', async () => {
    const request = {
      id: newId(),
      branchId,
      kind: 'kot.send',
      body: { lines: 1 },
    };

    await runOnce(testDb.db, request, makeWork({ kotNo: 'K-6' }));

    const changed = makeWork({ kotNo: 'K-6-more' });

    await expect(
      runOnce(testDb.db, { ...request, body: { lines: 2 } }, changed),
    ).rejects.toMatchObject({ statusCode: 409, code: 'request.id_reused' });
    expect(changed).not.toHaveBeenCalled();

    // The same body with its keys in another order is the same request
    const reordered = {
      id: newId(),
      branchId,
      kind: 'kot.send',
      body: { a: 1, b: { c: 2, d: 3 } },
    };

    await runOnce(testDb.db, reordered, makeWork({ kotNo: 'K-7' }));

    const resend = await runOnce(
      testDb.db,
      { ...reordered, body: { b: { d: 3, c: 2 }, a: 1 } },
      makeWork({ kotNo: 'K-7-again' }),
    );

    expect(resend).toEqual({ result: { kotNo: 'K-7' }, isRepeat: true });
  });

  it('refuses the same id for another kind of change, or from another branch', async () => {
    const request = {
      id: newId(),
      branchId,
      kind: 'kot.send',
      body: { lines: 1 },
    };
    const otherBranchId = await createBranch(testDb.db);

    await runOnce(testDb.db, request, makeWork({ kotNo: 'K-5' }));

    await expect(
      runOnce(
        testDb.db,
        { ...request, kind: 'order.line_cancel' },
        makeWork({ kotNo: 'X' }),
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'request.id_reused' });
    await expect(
      runOnce(
        testDb.db,
        { ...request, branchId: otherBranchId },
        makeWork({ kotNo: 'X' }),
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'request.id_reused' });
  });
});
