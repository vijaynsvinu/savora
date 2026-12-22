import { describe, expect, it } from 'vitest';

import { calculateDiscountPaise } from '../../src/money/discount';

describe('calculateDiscountPaise', () => {
  it('takes a percentage in basis points', () => {
    expect(
      calculateDiscountPaise({ type: 'percent', value: 1000 }, 25000),
    ).toBe(2500);
  });

  it('takes a flat amount in paise', () => {
    expect(calculateDiscountPaise({ type: 'flat', value: 2500 }, 25000)).toBe(
      2500,
    );
  });

  it('never goes above the amount', () => {
    expect(calculateDiscountPaise({ type: 'flat', value: 99999 }, 5000)).toBe(
      5000,
    );
    expect(
      calculateDiscountPaise({ type: 'percent', value: 15000 }, 5000),
    ).toBe(5000);
  });

  it('never goes below zero', () => {
    expect(calculateDiscountPaise({ type: 'flat', value: -500 }, 5000)).toBe(0);
  });
});
