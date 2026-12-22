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

  return Number.isNaN(date.getTime()) ? null : date;
}

/** The branch's calendar date (`2026-12-22`) at the moment of `date`. */
export function getBusinessDate(
  date: Date,
  utcOffsetMinutes: number = INDIA_UTC_OFFSET_MINUTES,
): string {
  const shifted = new Date(date.getTime() + utcOffsetMinutes * 60_000);

  return shifted.toISOString().slice(0, 10);
}

/** The Indian financial year (April to March) of a business date, like `2026-27`. */
export function getFinancialYear(businessDate: string): string {
  const year = Number(businessDate.slice(0, 4));
  const month = Number(businessDate.slice(5, 7));
  const startYear = month >= 4 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');

  return `${startYear}-${endYearShort}`;
}
