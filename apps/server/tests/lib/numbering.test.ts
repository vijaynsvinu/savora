import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  formatBillNumber,
  getPeriodKey,
  peekNextNumber,
  takeNextNumber,
  type INumberKey,
} from '../../src/lib/numbering';
import { runInTransaction } from '../../src/lib/transaction';
import { createBranch } from '../helpers/seed';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.cleanup();
});

async function take(key: INumberKey): Promise<number> {
  return runInTransaction(testDb.db, (tx) => takeNextNumber(tx, key));
}

describe('taking the next number', () => {
  it('NU-01 counts 1, 2, 3 in order from the database', async () => {
    const key: INumberKey = {
      branchId: await createBranch(testDb.db),
      series: 'bill',
      periodKey: '2026-27',
    };

    const numbers = [await take(key), await take(key), await take(key)];

    expect(numbers).toEqual([1, 2, 3]);
  });

  it('NU-01 keeps each series, branch and period apart', async () => {
    const branchId = await createBranch(testDb.db);
    const otherBranchId = await createBranch(testDb.db);
    const bill = { branchId, series: 'bill', periodKey: '2026-27' } as const;

    await take(bill);
    await take(bill);

    expect(await take({ ...bill, series: 'kot' })).toBe(1);
    expect(await take({ ...bill, branchId: otherBranchId })).toBe(1);
    expect(await take({ ...bill, periodKey: '2027-28' })).toBe(1);
    expect(await take(bill)).toBe(3);
  });

  it('NU-02 fifty payments at the same moment get fifty different numbers with no gap', async () => {
    const key: INumberKey = {
      branchId: await createBranch(testDb.db),
      series: 'bill',
      periodKey: '2026-27',
    };

    const numbers = await Promise.all(
      Array.from({ length: 50 }, () => take(key)),
    );

    const sorted = [...numbers].sort((a, b) => a - b);
    expect(sorted).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
  });

  it('PM-02 a failed transaction gives its number back, so there is no gap', async () => {
    const key: INumberKey = {
      branchId: await createBranch(testDb.db),
      series: 'bill',
      periodKey: '2026-27',
    };
    await take(key);

    const failed = runInTransaction(testDb.db, async (tx) => {
      await takeNextNumber(tx, key);
      throw new Error('the payment failed after the number was taken');
    });

    await expect(failed).rejects.toThrow('the payment failed');
    expect(await take(key)).toBe(2);
  });

  it('peeks at the next number without using it', async () => {
    const key: INumberKey = {
      branchId: await createBranch(testDb.db),
      series: 'bill',
      periodKey: '2026-27',
    };

    expect(await peekNextNumber(testDb.db, key)).toBe(1);
    expect(await peekNextNumber(testDb.db, key)).toBe(1);
    await take(key);
    expect(await peekNextNumber(testDb.db, key)).toBe(2);
    expect(await take(key)).toBe(2);
  });
});

describe('the period a number belongs to', () => {
  it('NU-03 bills restart on 1 April (India time), not at midnight UTC and never daily', () => {
    // 23:59:59 on 31 March in India is still the old year
    const lastSecond = new Date('2027-03-31T18:29:59Z');
    // 00:00:00 on 1 April in India is the new year
    const firstSecond = new Date('2027-03-31T18:30:00Z');
    const nextDay = new Date('2026-12-23T05:00:00Z');
    const thisDay = new Date('2026-12-22T05:00:00Z');

    expect(getPeriodKey('financial_year', lastSecond)).toBe('2026-27');
    expect(getPeriodKey('financial_year', firstSecond)).toBe('2027-28');
    expect(getPeriodKey('financial_year', thisDay)).toBe(
      getPeriodKey('financial_year', nextDay),
    );
  });

  it('gives the day, the shift or nothing for the other restarts', () => {
    const now = new Date('2026-12-22T20:00:00Z');

    expect(getPeriodKey('day', now)).toBe('2026-12-23');
    expect(getPeriodKey('shift', now, { shiftId: 'shift-1' })).toBe('shift-1');
    expect(getPeriodKey('never', now)).toBe('');
  });

  it('refuses a shift restart with no shift', () => {
    expect(() => getPeriodKey('shift', new Date())).toThrow('shift id');
  });

  it('NU-03 a bill after 1 April starts at 1 again and the old year keeps counting', async () => {
    const branchId = await createBranch(testDb.db);
    const oldYear = getPeriodKey(
      'financial_year',
      new Date('2027-03-31T18:29:59Z'),
    );
    const newYear = getPeriodKey(
      'financial_year',
      new Date('2027-03-31T18:30:00Z'),
    );

    await take({ branchId, series: 'bill', periodKey: oldYear });
    await take({ branchId, series: 'bill', periodKey: oldYear });

    expect(await take({ branchId, series: 'bill', periodKey: newYear })).toBe(
      1,
    );
    expect(await take({ branchId, series: 'bill', periodKey: oldYear })).toBe(
      3,
    );
  });
});

describe('writing a bill number', () => {
  const format = {
    prefix: 'MN',
    yearPart: 'financial_year',
    digits: 5,
  } as const;

  it('writes the branch code, the financial year and the padded number', () => {
    expect(formatBillNumber(format, '2026-27', 1)).toBe('MN/26-27/00001');
    expect(formatBillNumber(format, '2026-27', 18343)).toBe('MN/26-27/18343');
  });

  it('leaves out the year or the prefix when asked', () => {
    expect(
      formatBillNumber({ ...format, yearPart: 'none' }, '2026-27', 7),
    ).toBe('MN/00007');
    expect(formatBillNumber({ ...format, prefix: '' }, '2026-27', 7)).toBe(
      '26-27/00007',
    );
  });

  it('allows exactly 16 characters and refuses 17', () => {
    const wide = {
      prefix: 'ABCD',
      yearPart: 'financial_year',
      digits: 5,
    } as const;

    expect(formatBillNumber(wide, '2026-27', 1)).toHaveLength(16);
    // The number itself outgrows its 5 digits
    expect(() => formatBillNumber(wide, '2026-27', 100_000)).toThrow(
      'not allowed',
    );
    expect(() =>
      formatBillNumber({ ...wide, digits: 6 }, '2026-27', 1),
    ).toThrow('not allowed');
  });

  it('refuses a character GST does not allow', () => {
    expect(() =>
      formatBillNumber({ ...format, prefix: 'M N' }, '2026-27', 1),
    ).toThrow('not allowed');
    expect(() =>
      formatBillNumber({ ...format, prefix: 'M#' }, '2026-27', 1),
    ).toThrow('not allowed');
  });
});
