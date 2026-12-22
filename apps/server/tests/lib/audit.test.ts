import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { writeAuditLog } from '../../src/lib/audit';
import { runInTransaction } from '../../src/lib/transaction';
import { createBranch, createStaff } from '../helpers/seed';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.cleanup();
});

describe('writing an audit row', () => {
  it('saves who did what, with the before and after as JSON text', async () => {
    const branchId = await createBranch(testDb.db);
    const staff = await createStaff(testDb.db, { branchId });

    await runInTransaction(testDb.db, (tx) =>
      writeAuditLog(tx, {
        branchId,
        entity: 'bill',
        entityId: 'bill-1',
        action: 'bill.cancel',
        userId: staff.id,
        reason: 'Customer left',
        before: { status: 'open' },
        after: { status: 'cancelled' },
      }),
    );

    const row = await testDb.db.auditLog.findFirstOrThrow({
      where: { branchId },
    });
    expect(row).toMatchObject({
      entity: 'bill',
      entityId: 'bill-1',
      action: 'bill.cancel',
      userId: staff.id,
      reason: 'Customer left',
      before: '{"status":"open"}',
      after: '{"status":"cancelled"}',
    });
  });

  it('works with nobody signed in and no before or after', async () => {
    const branchId = await createBranch(testDb.db);

    await runInTransaction(testDb.db, (tx) =>
      writeAuditLog(tx, {
        branchId,
        entity: 'device',
        entityId: 'device-1',
        action: 'device.join',
      }),
    );

    const row = await testDb.db.auditLog.findFirstOrThrow({
      where: { branchId },
    });
    expect(row).toMatchObject({ userId: null, before: null, after: null });
  });

  it('is saved with the change or not at all', async () => {
    const branchId = await createBranch(testDb.db);

    const failed = runInTransaction(testDb.db, async (tx) => {
      await writeAuditLog(tx, {
        branchId,
        entity: 'bill',
        entityId: 'bill-2',
        action: 'bill.pay',
      });
      throw new Error('the change failed');
    });

    await expect(failed).rejects.toThrow('the change failed');
    expect(await testDb.db.auditLog.count({ where: { branchId } })).toBe(0);
  });
});
