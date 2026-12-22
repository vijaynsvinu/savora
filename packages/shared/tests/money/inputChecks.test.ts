import { describe, expect, it } from 'vitest';

import { calculateBillTotals } from '../../src/money/billTotals';
import {
  allocateProportionally,
  divideAndRound,
  formatMoney,
  parseRupeesToPaise,
} from '../../src/money/money';

const oneLine = (
  overrides: Partial<Parameters<typeof calculateBillTotals>[0]['lines'][0]>,
) =>
  calculateBillTotals({
    lines: [
      { unitPricePaise: 1000, quantity: 1, rateBasisPoints: 500, ...overrides },
    ],
    priceMode: 'exclusive',
    roundOffMode: 'none',
  });

describe('allocateProportionally refuses bad numbers', () => {
  it('refuses a negative or fractional total and weights', () => {
    expect(() => allocateProportionally(-1, [1, 2])).toThrow();
    expect(() => allocateProportionally(10.5, [1, 2])).toThrow();
    expect(() => allocateProportionally(10, [5, -5, 10])).toThrow();
    expect(() => allocateProportionally(10, [1.5, 2])).toThrow();
  });

  it('still shares good numbers as before', () => {
    expect(allocateProportionally(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocateProportionally(0, [0, 0])).toEqual([0, 0]);
  });
});

describe('calculateBillTotals refuses bad lines', () => {
  it('refuses a negative price or quantity', () => {
    expect(() => oneLine({ unitPricePaise: -500 })).toThrow(/unitPricePaise/);
    expect(() => oneLine({ quantity: -2 })).toThrow(/quantity/);
  });

  it('refuses a tax rate over 100%', () => {
    expect(() => oneLine({ rateBasisPoints: 10001 })).toThrow(
      /rateBasisPoints/,
    );
  });

  it('refuses a line amount that is too big to add up exactly', () => {
    expect(() =>
      oneLine({ unitPricePaise: Number.MAX_SAFE_INTEGER, quantity: 2 }),
    ).toThrow(/line amount/);
  });

  it('refuses a percent discount over 100%', () => {
    expect(() =>
      oneLine({ discount: { type: 'percent', value: 10001 } }),
    ).toThrow(/discount value/);
  });
});

describe('parseRupeesToPaise comma rules', () => {
  it('accepts Indian and Western grouping, and the rupee sign', () => {
    expect(parseRupeesToPaise('12,34,567')).toBe(123456700);
    expect(parseRupeesToPaise('1,234,567.5')).toBe(123456750);
    expect(parseRupeesToPaise('₹ 1,234.50')).toBe(123450);
    expect(parseRupeesToPaise('999')).toBe(99900);
  });

  it('refuses commas in the wrong place instead of guessing', () => {
    expect(parseRupeesToPaise('1,00')).toBeNull();
    expect(parseRupeesToPaise('5,0')).toBeNull();
    expect(parseRupeesToPaise('1,2,3,4')).toBeNull();
    expect(parseRupeesToPaise('1 2 3')).toBeNull();
    expect(parseRupeesToPaise(',100')).toBeNull();
  });
});

describe('formatMoney refuses bad numbers', () => {
  it('throws for NaN, fractions and unsafe integers', () => {
    expect(() => formatMoney(Number.NaN)).toThrow();
    expect(() => formatMoney(0.5)).toThrow();
    expect(() => formatMoney(2 ** 60)).toThrow();
  });

  it('still prints good numbers', () => {
    expect(formatMoney(123456789)).toBe('₹12,34,567.89');
    expect(formatMoney(-5)).toBe('-₹0.05');
  });
});

describe('divideAndRound refuses what it cannot do exactly', () => {
  it('refuses a zero denominator, fractions and numbers past 2^53', () => {
    expect(() => divideAndRound(5, 0)).toThrow();
    expect(() => divideAndRound(5.5, 2)).toThrow();
    expect(() => divideAndRound(2 ** 53, 10000)).toThrow();
    expect(() => divideAndRound(Number.NaN, 2)).toThrow();
  });
});
