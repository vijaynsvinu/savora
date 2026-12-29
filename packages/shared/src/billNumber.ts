import { getFinancialYear } from './time';

/** GST: a bill number is at most 16 characters of letters, digits, hyphens and slashes (Rule 46). */
export const MAX_BILL_NUMBER_LENGTH = 16;
const BILL_NUMBER_PATTERN = /^[A-Za-z0-9/-]+$/;

export const BILL_YEAR_PARTS = ['financial_year', 'date', 'none'] as const;
export type TBillYearPart = (typeof BILL_YEAR_PARTS)[number];

export const BILL_NUMBER_MIN_DIGITS = 4;
export const BILL_NUMBER_MAX_DIGITS = 6;

export interface IBillNumberFormat {
  /** Up to 4 characters, usually the branch code. Can be empty. */
  prefix: string;
  /** The financial year (`26-27`), the date of the bill (`261222`), or nothing. */
  yearPart: TBillYearPart;
  /** 4 to 6 digits, padded with zeros. */
  digits: number;
}

function yearText(yearPart: TBillYearPart, businessDate: string): string {
  if (yearPart === 'financial_year') {
    return getFinancialYear(businessDate).slice(2);
  }

  return yearPart === 'date' ? businessDate.replaceAll('-', '').slice(2) : '';
}

function build(
  format: IBillNumberFormat,
  businessDate: string,
  number: number,
): string {
  return [
    format.prefix,
    yearText(format.yearPart, businessDate),
    String(number).padStart(format.digits, '0'),
  ]
    .filter((part) => part !== '')
    .join('/');
}

function isAllowedText(text: string): boolean {
  return (
    text.length <= MAX_BILL_NUMBER_LENGTH && BILL_NUMBER_PATTERN.test(text)
  );
}

/** False once a series has grown so far that its number passes the 16 characters. */
export function fitsBillNumber(
  format: IBillNumberFormat,
  businessDate: string,
  number: number,
): boolean {
  return isAllowedText(build(format, businessDate, number));
}

/** `MN/26-27/00001`. Refuses a number the GST rules would not accept. `businessDate` is like `2026-12-22`. */
export function formatBillNumber(
  format: IBillNumberFormat,
  businessDate: string,
  number: number,
): string {
  if (!Number.isSafeInteger(number) || number < 1) {
    throw new Error(`A bill number starts at 1, not ${number}.`);
  }

  const text = build(format, businessDate, number);

  if (!isAllowedText(text)) {
    throw new Error(
      `The bill number "${text}" is not allowed: at most ${MAX_BILL_NUMBER_LENGTH} letters, digits, hyphens and slashes.`,
    );
  }

  return text;
}

/**
 * True when even the widest number this format can make (all nines) stays within the GST rules.
 * The settings screen and the server check this before saving a format, so a payment never meets
 * a number it cannot write.
 */
export function isBillNumberFormatAllowed(format: IBillNumberFormat): boolean {
  const { digits } = format;

  if (
    !Number.isInteger(digits) ||
    digits < BILL_NUMBER_MIN_DIGITS ||
    digits > BILL_NUMBER_MAX_DIGITS ||
    format.prefix.length > 4
  ) {
    return false;
  }

  return isAllowedText(build(format, '2099-12-31', 10 ** digits - 1));
}

/** `K-125`, or just `125` when the prefix is empty. A KOT number is short so the kitchen can call it out. */
export function formatKotNumber(prefix: string, number: number): string {
  return prefix === '' ? String(number) : `${prefix}-${number}`;
}
