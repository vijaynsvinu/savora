// Times are stored in UTC. A branch's own day is worked out with its offset from UTC.

/** India has no daylight saving, so a fixed offset is enough. */
export const INDIA_UTC_OFFSET_MINUTES = 330;

const UTC_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export function nowUtcIso(): string {
  return new Date().toISOString();
}

/** Reads a UTC time like `2026-12-22T08:30:00.000Z`. Returns null for anything else. */
export function parseUtcIso(text: string): Date | null {
  if (!UTC_ISO_PATTERN.test(text)) return null;

  const date = new Date(text);

  if (Number.isNaN(date.getTime())) return null;

  // 2026-02-31 would roll over to March 3, 24:00 to the next day and 10:30:75 to 10:31:15:
  // the date and time to the second must come back unchanged
  const sameToTheSecond = date.toISOString().slice(0, 19) === text.slice(0, 19);

  return sameToTheSecond ? date : null;
}

/** The branch's calendar date (`2026-12-22`) at the moment of `date`. */
export function getBusinessDate(
  date: Date,
  utcOffsetMinutes: number = INDIA_UTC_OFFSET_MINUTES,
): string {
  const shifted = new Date(date.getTime() + utcOffsetMinutes * 60_000);

  return shifted.toISOString().slice(0, 10);
}

/** A bill before this hour counts in the day before. A branch setting from 4.9 (D12). */
export const DEFAULT_DAY_CUTOFF_HOUR = 4;

/** The day a bill counts in for sales, which runs past midnight up to the cut-off hour. */
export function getBusinessDay(
  date: Date,
  cutoffHour: number = DEFAULT_DAY_CUTOFF_HOUR,
  utcOffsetMinutes: number = INDIA_UTC_OFFSET_MINUTES,
): string {
  return getBusinessDate(date, utcOffsetMinutes - cutoffHour * 60);
}

/**
 * The moment the branch's calendar day ends (its next midnight), as a UTC time. At 23:30 in India
 * that is 30 minutes away; at 00:10 it is almost 24 hours away.
 */
export function getEndOfBusinessDay(
  date: Date,
  utcOffsetMinutes: number = INDIA_UTC_OFFSET_MINUTES,
): Date {
  const shifted = new Date(date.getTime() + utcOffsetMinutes * 60_000);
  const nextMidnightShifted = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + 1,
  );

  return new Date(nextMidnightShifted - utcOffsetMinutes * 60_000);
}

/** The Indian financial year (April to March) of a business date, like `2026-27`. */
export function getFinancialYear(businessDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(businessDate)) {
    throw new Error(
      `A business date looks like 2026-12-22, not "${businessDate}".`,
    );
  }

  const year = Number(businessDate.slice(0, 4));
  const month = Number(businessDate.slice(5, 7));
  const startYear = month >= 4 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');

  return `${startYear}-${endYearShort}`;
}
