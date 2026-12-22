import { describe, expect, it } from 'vitest';

import { getBusinessDate, getFinancialYear, parseUtcIso } from '../src/time';

describe('parseUtcIso', () => {
  it('reads UTC times', () => {
    expect(parseUtcIso('2026-12-22T08:30:00.000Z')?.getTime()).toBe(
      Date.UTC(2026, 11, 22, 8, 30),
    );
    expect(parseUtcIso('2026-12-22T08:30:00Z')).not.toBeNull();
  });

  it('refuses times without Z, dates alone and impossible dates', () => {
    expect(parseUtcIso('2026-12-22T08:30:00+05:30')).toBeNull();
    expect(parseUtcIso('2026-12-22')).toBeNull();
    expect(parseUtcIso('2026-13-45T08:30:00Z')).toBeNull();
  });
});

describe('getBusinessDate', () => {
  it('uses India time by default, so late evening UTC is the next day', () => {
    expect(getBusinessDate(new Date('2026-12-22T19:00:00Z'))).toBe(
      '2026-12-23',
    );
    expect(getBusinessDate(new Date('2026-12-22T18:29:59Z'))).toBe(
      '2026-12-22',
    );
  });

  it('takes another offset', () => {
    expect(getBusinessDate(new Date('2026-12-22T23:00:00Z'), 0)).toBe(
      '2026-12-22',
    );
  });
});

describe('getFinancialYear', () => {
  it('runs from April to March', () => {
    expect(getFinancialYear('2026-04-01')).toBe('2026-27');
    expect(getFinancialYear('2027-03-31')).toBe('2026-27');
    expect(getFinancialYear('2026-12-22')).toBe('2026-27');
    expect(getFinancialYear('2099-06-01')).toBe('2099-00');
  });
});

describe('getFinancialYear with a bad date', () => {
  it('refuses text that is not a business date, so NaN never reaches a bill number', () => {
    for (const text of ['', '22-12-2026', '2026-12-22T10:00:00Z', 'abc']) {
      expect(() => getFinancialYear(text)).toThrow();
    }
  });
});
