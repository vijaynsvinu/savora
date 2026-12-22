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

/** GST: a bill number is at most 16 characters of letters, digits, hyphens and slashes (Rule 46). */
export const MAX_BILL_NUMBER_LENGTH = 16;
const BILL_NUMBER_PATTERN = /^[A-Za-z0-9/-]+$/;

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

export interface IBillNumberFormat {
  /** Up to 4 characters, usually the branch code. Can be empty. */
  prefix: string;
  /** Leave the year out of the number, or put the financial year in it. */
  yearPart: 'financial_year' | 'none';
  /** 4 to 6 digits, padded with zeros. */
  digits: number;
}

/** `MN/26-27/00001`. Refuses a number the GST rules would not accept. */
export function formatBillNumber(
  format: IBillNumberFormat,
  financialYear: string,
  number: number,
): string {
  const parts = [
    format.prefix,
    format.yearPart === 'financial_year' ? financialYear.slice(2) : '',
    String(number).padStart(format.digits, '0'),
  ].filter((part) => part !== '');
  const text = parts.join('/');

  if (text.length > MAX_BILL_NUMBER_LENGTH || !BILL_NUMBER_PATTERN.test(text)) {
    throw new Error(
      `The bill number "${text}" is not allowed: at most ${MAX_BILL_NUMBER_LENGTH} letters, digits, hyphens and slashes.`,
    );
  }

  return text;
}
