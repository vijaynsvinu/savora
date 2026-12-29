import { describe, expect, it } from 'vitest';

import {
  getBusinessDate,
  getBusinessDay,
  getEndOfBusinessDay,
  getFinancialYear,
  parseUtcIso,
} from '../src/time';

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

describe('getEndOfBusinessDay', () => {
  it('is the next midnight in India, as a UTC time', () => {
    // 10:00 India on Dec 22 -> midnight India Dec 23 = 18:30 UTC Dec 22
    expect(
      getEndOfBusinessDay(new Date('2026-12-22T04:30:00Z')).toISOString(),
    ).toBe('2026-12-22T18:30:00.000Z');
  });

  it('is 30 minutes away at 23:30 and almost a day away at 00:10', () => {
    expect(
      getEndOfBusinessDay(new Date('2026-12-22T18:00:00Z')).toISOString(),
    ).toBe('2026-12-22T18:30:00.000Z');
    expect(
      getEndOfBusinessDay(new Date('2026-12-22T18:40:00Z')).toISOString(),
    ).toBe('2026-12-23T18:30:00.000Z');
  });

  it('moves to the next day exactly at midnight, and works across a month end', () => {
    expect(
      getEndOfBusinessDay(new Date('2026-12-22T18:30:00Z')).toISOString(),
    ).toBe('2026-12-23T18:30:00.000Z');
    expect(
      getEndOfBusinessDay(new Date('2026-12-31T05:00:00Z')).toISOString(),
    ).toBe('2026-12-31T18:30:00.000Z');
  });

  it('takes the branch offset when it is not India', () => {
    expect(
      getEndOfBusinessDay(new Date('2026-12-22T10:00:00Z'), 0).toISOString(),
    ).toBe('2026-12-23T00:00:00.000Z');
  });
});

describe('getBusinessDay', () => {
  it('keeps a bill before 4 AM in India on the day before', () => {
    // 03:59 and 04:00 in India on 2 January
    expect(getBusinessDay(new Date('2027-01-01T22:29:00Z'))).toBe('2027-01-01');
    expect(getBusinessDay(new Date('2027-01-01T22:30:00Z'))).toBe('2027-01-02');
  });
});
