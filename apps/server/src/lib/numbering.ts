import {
  getBusinessDate,
  getFinancialYear,
  type TNumberSeries,
} from '@savora/shared';

import type { TDb } from './db';
import type { TTx } from './transaction';

/** When a series starts again from 1. Bills use `financial_year` or `never`, never `day` (rule NU-03). */
export type TRestart = 'financial_year' | 'day' | 'shift' | 'never';

export interface IPeriodOptions {
  /** Needed when the series restarts each shift. */
  shiftId?: string;
  utcOffsetMinutes?: number;
}

/**
 * The key of the period a number belongs to: the financial year (`2026-27`), the day
 * (`2026-12-22`), the shift id, or empty when the series never restarts.
 */
export function getPeriodKey(
  restart: TRestart,
  now: Date,
  options: IPeriodOptions = {},
): string {
  if (restart === 'never') return '';

  if (restart === 'shift') {
    if (!options.shiftId) {
      throw new Error('A series that restarts each shift needs the shift id.');
    }

    return options.shiftId;
  }

  const businessDate = getBusinessDate(now, options.utcOffsetMinutes);

  return restart === 'day' ? businessDate : getFinancialYear(businessDate);
}

export interface INumberKey {
  branchId: string;
  series: TNumberSeries;
  periodKey: string;
}

/**
 * Takes the next number of a series. Call it inside the transaction that uses the number, so a
 * failed transaction gives the number back and leaves no gap (rules NU-01 and PM-02). The
 * increment is one statement, so two payments at the same moment never get the same number.
 */
export async function takeNextNumber(
  tx: TTx,
  key: INumberKey,
): Promise<number> {
  const row = await tx.numberSequence.upsert({
    where: { branchId_series_periodKey: key },
    create: { ...key, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } },
    select: { lastNumber: true },
  });

  return row.lastNumber;
}

/** Makes sure the series has got at least this far, so the next number is higher. */
export async function raiseNumber(
  tx: TTx,
  key: INumberKey,
  atLeast: number,
): Promise<void> {
  if (atLeast < 1) return;

  await tx.numberSequence.upsert({
    where: { branchId_series_periodKey: key },
    create: { ...key, lastNumber: atLeast },
    update: {},
  });
  await tx.numberSequence.updateMany({
    where: { ...key, lastNumber: { lt: atLeast } },
    data: { lastNumber: atLeast },
  });
}

/** Puts the series at this count, also lower than it was. Only where that repeats nothing. */
export async function setNumber(
  tx: TTx,
  key: INumberKey,
  lastNumber: number,
): Promise<void> {
  await tx.numberSequence.upsert({
    where: { branchId_series_periodKey: key },
    create: { ...key, lastNumber },
    update: { lastNumber },
  });
}

/** The number the next `takeNextNumber` will give, without using it. For the settings preview. */
export async function peekNextNumber(
  db: TDb | TTx,
  key: INumberKey,
): Promise<number> {
  const row = await db.numberSequence.findUnique({
    where: { branchId_series_periodKey: key },
    select: { lastNumber: true },
  });

  return (row?.lastNumber ?? 0) + 1;
}
