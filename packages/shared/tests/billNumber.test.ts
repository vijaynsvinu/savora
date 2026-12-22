import { describe, expect, it } from 'vitest';

import {
  formatBillNumber,
  isBillNumberFormatAllowed,
  type IBillNumberFormat,
} from '../src/billNumber';

const format: IBillNumberFormat = {
  prefix: 'MN',
  yearPart: 'financial_year',
  digits: 5,
};

describe('writing a bill number', () => {
  it('writes the branch code, the financial year and the padded number', () => {
    expect(formatBillNumber(format, '2026-12-22', 1)).toBe('MN/26-27/00001');
    expect(formatBillNumber(format, '2026-12-22', 18343)).toBe(
      'MN/26-27/18343',
    );
  });

  it('uses the financial year of the date, so January is still the old year', () => {
    expect(formatBillNumber(format, '2027-01-15', 7)).toBe('MN/26-27/00007');
    expect(formatBillNumber(format, '2027-04-01', 7)).toBe('MN/27-28/00007');
  });

  it('can put the date of the bill in the number (YYMMDD), or no year', () => {
    expect(
      formatBillNumber({ ...format, yearPart: 'date' }, '2026-12-22', 7),
    ).toBe('MN/261222/00007');
    expect(
      formatBillNumber({ ...format, yearPart: 'none' }, '2026-12-22', 7),
    ).toBe('MN/00007');
  });

  it('refuses a number below 1 or one that is not a whole number', () => {
    for (const number of [0, -1, 1.5, Number.NaN]) {
      expect(() => formatBillNumber(format, '2026-12-22', number)).toThrow();
    }
  });

  it('leaves out an empty prefix', () => {
    expect(formatBillNumber({ ...format, prefix: '' }, '2026-12-22', 7)).toBe(
      '26-27/00007',
    );
  });

  it('allows exactly 16 characters and refuses 17', () => {
    const wide = {
      prefix: 'ABCD',
      yearPart: 'financial_year',
      digits: 5,
    } as const;

    expect(formatBillNumber(wide, '2026-12-22', 1)).toHaveLength(16);
    // The number itself outgrows its 5 digits
    expect(() => formatBillNumber(wide, '2026-12-22', 100_000)).toThrow(
      'not allowed',
    );
    expect(() =>
      formatBillNumber({ ...wide, digits: 6 }, '2026-12-22', 1),
    ).toThrow('not allowed');
  });

  it('refuses a character GST does not allow', () => {
    expect(() =>
      formatBillNumber({ ...format, prefix: 'M N' }, '2026-12-22', 1),
    ).toThrow('not allowed');
    expect(() =>
      formatBillNumber({ ...format, prefix: 'M#' }, '2026-12-22', 1),
    ).toThrow('not allowed');
  });
});

describe('checking a format before it is saved', () => {
  it('accepts a format whose widest number fits in 16 characters', () => {
    expect(isBillNumberFormatAllowed(format)).toBe(true);
    expect(
      isBillNumberFormatAllowed({
        prefix: 'ABCD',
        yearPart: 'financial_year',
        digits: 5,
      }),
    ).toBe(true);
    expect(
      isBillNumberFormatAllowed({
        prefix: 'ABCD',
        yearPart: 'none',
        digits: 6,
      }),
    ).toBe(true);
  });

  it('refuses a 4 letter prefix with the financial year and 6 digits (17 characters)', () => {
    expect(
      isBillNumberFormatAllowed({
        prefix: 'ABCD',
        yearPart: 'financial_year',
        digits: 6,
      }),
    ).toBe(false);
  });

  it('refuses the date with a 4 letter prefix and 6 digits (18 characters)', () => {
    expect(
      isBillNumberFormatAllowed({
        prefix: 'ABCD',
        yearPart: 'date',
        digits: 6,
      }),
    ).toBe(false);
  });

  it('refuses a bad prefix, a long prefix and a digit count outside 4 to 6', () => {
    expect(isBillNumberFormatAllowed({ ...format, prefix: 'M N' })).toBe(false);
    expect(isBillNumberFormatAllowed({ ...format, prefix: 'ABCDE' })).toBe(
      false,
    );
    expect(isBillNumberFormatAllowed({ ...format, digits: 3 })).toBe(false);
    expect(isBillNumberFormatAllowed({ ...format, digits: 7 })).toBe(false);
    expect(isBillNumberFormatAllowed({ ...format, digits: 5.5 })).toBe(false);
  });

  it('agrees with formatBillNumber: an allowed format never throws on its widest number', () => {
    const prefixes = ['', 'M', 'MN', 'ABCD'];
    const yearParts = ['financial_year', 'date', 'none'] as const;

    for (const prefix of prefixes) {
      for (const yearPart of yearParts) {
        for (const digits of [4, 5, 6]) {
          const candidate = { prefix, yearPart, digits };
          const widest = 10 ** digits - 1;

          if (isBillNumberFormatAllowed(candidate)) {
            expect(() =>
              formatBillNumber(candidate, '2099-12-31', widest),
            ).not.toThrow();
          } else {
            expect(() =>
              formatBillNumber(candidate, '2099-12-31', widest),
            ).toThrow();
          }
        }
      }
    }
  });
});
