import { describe, expect, it } from 'vitest';

import {
  allocateProportionally,
  calculatePercentOfAmount,
  divideAndRound,
  formatMoney,
  parseRupeesToPaise,
} from '../../src/money/money';

describe('divideAndRound', () => {
  it('rounds halves away from zero', () => {
    expect(divideAndRound(5, 2)).toBe(3);
    expect(divideAndRound(-5, 2)).toBe(-3);
    expect(divideAndRound(25, 10)).toBe(3);
  });

  it('rounds the rest to the nearest whole number', () => {
    expect(divideAndRound(4, 3)).toBe(1);
    expect(divideAndRound(2, 3)).toBe(1);
    expect(divideAndRound(1, 3)).toBe(0);
    expect(divideAndRound(-1, 3)).toBe(0);
  });

  it('gives a plain zero, never -0', () => {
    expect(Object.is(divideAndRound(-1, 3), 0)).toBe(true);
    expect(Object.is(divideAndRound(0, 5), 0)).toBe(true);
  });

  it('is exact for large money amounts', () => {
    // 1 crore rupees at 18% GST, in paise
    expect(divideAndRound(1_000_000_000 * 1800, 10000)).toBe(180_000_000);
  });
});

describe('calculatePercentOfAmount', () => {
  it('takes basis points, so 5% is 500', () => {
    expect(calculatePercentOfAmount(9000, 500)).toBe(450);
    expect(calculatePercentOfAmount(9000, 1800)).toBe(1620);
  });

  it('rounds to the nearest paisa', () => {
    expect(calculatePercentOfAmount(1999, 500)).toBe(100); // 99.95
    expect(calculatePercentOfAmount(10, 500)).toBe(1); // 0.5 goes up
    expect(calculatePercentOfAmount(9, 500)).toBe(0); // 0.45
  });
});

describe('allocateProportionally', () => {
  it('shares so the parts add up exactly', () => {
    expect(allocateProportionally(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocateProportionally(1000, [10000, 20000])).toEqual([333, 667]);
  });

  it('gives each part by its weight', () => {
    expect(allocateProportionally(3000, [10000, 20000])).toEqual([1000, 2000]);
  });

  it('gives nothing to a part with no weight', () => {
    expect(allocateProportionally(500, [0, 1000, 0])).toEqual([0, 500, 0]);
  });

  it('gives all zeros when every weight is zero', () => {
    expect(allocateProportionally(0, [0, 0])).toEqual([0, 0]);
    expect(allocateProportionally(0, [])).toEqual([]);
  });

  it('always adds up to the total', () => {
    let seed = 12345;
    const nextNumber = (max: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % max;
    };

    for (let round = 0; round < 500; round++) {
      const weights = Array.from({ length: 1 + nextNumber(6) }, () =>
        nextNumber(500000),
      );
      const total = nextNumber(300000);
      const parts = allocateProportionally(total, weights);
      const weightSum = weights.reduce((sum, weight) => sum + weight, 0);

      if (weightSum > 0) {
        expect(parts.reduce((sum, part) => sum + part, 0)).toBe(total);
      }
    }
  });
});

describe('parseRupeesToPaise', () => {
  it('reads whole rupees and paise', () => {
    expect(parseRupeesToPaise('90')).toBe(9000);
    expect(parseRupeesToPaise('90.5')).toBe(9050);
    expect(parseRupeesToPaise('90.50')).toBe(9050);
    expect(parseRupeesToPaise('0.07')).toBe(7);
  });

  it('ignores the rupee sign, commas and spaces', () => {
    expect(parseRupeesToPaise('₹1,234.50')).toBe(123450);
    expect(parseRupeesToPaise(' 12,34,567 ')).toBe(123456700);
  });

  it('does not lose paise to floating point', () => {
    expect(parseRupeesToPaise('1.15')).toBe(115);
    expect(parseRupeesToPaise('19.99')).toBe(1999);
  });

  it('gives null for anything that is not an amount', () => {
    for (const text of ['', 'abc', '-5', '1.234', '1.', '.5', '1.2.3', '1e3']) {
      expect(parseRupeesToPaise(text)).toBeNull();
    }
  });
});

describe('formatMoney', () => {
  it('always shows two decimals', () => {
    expect(formatMoney(0)).toBe('₹0.00');
    expect(formatMoney(99)).toBe('₹0.99');
    expect(formatMoney(9000)).toBe('₹90.00');
    expect(formatMoney(9050)).toBe('₹90.50');
  });

  it('groups digits the Indian way', () => {
    expect(formatMoney(99900)).toBe('₹999.00');
    expect(formatMoney(100000)).toBe('₹1,000.00');
    expect(formatMoney(12345678)).toBe('₹1,23,456.78');
    expect(formatMoney(100000000)).toBe('₹10,00,000.00');
  });

  it('shows the sign before the rupee sign', () => {
    expect(formatMoney(-550)).toBe('-₹5.50');
  });
});
