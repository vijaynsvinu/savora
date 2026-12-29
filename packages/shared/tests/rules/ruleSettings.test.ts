import { describe, expect, it } from 'vitest';

import {
  calculatePointsEarned,
  DEFAULT_BILLING_RULES,
  DEFAULT_CUSTOMER_POINTS,
  DEFAULT_DISCOUNT_LIMITS,
  DEFAULT_LEAVE_RULES,
  discountLimitSchema,
  getUncappedPercentBp,
  isDiscountWithinLimit,
  RULE_SETTINGS,
} from '../../src/rules/ruleSettings';

describe('rule settings', () => {
  it('every default passes its own schema', () => {
    expect(
      RULE_SETTINGS['customer.points'].schema.parse(DEFAULT_CUSTOMER_POINTS),
    ).toEqual(DEFAULT_CUSTOMER_POINTS);
    expect(
      RULE_SETTINGS['billing.rules'].schema.parse(DEFAULT_BILLING_RULES),
    ).toEqual(DEFAULT_BILLING_RULES);
    expect(
      RULE_SETTINGS['leave.rules'].schema.parse(DEFAULT_LEAVE_RULES),
    ).toEqual(DEFAULT_LEAVE_RULES);

    for (const limit of Object.values(DEFAULT_DISCOUNT_LIMITS)) {
      expect(discountLimitSchema.parse(limit)).toEqual(limit);
    }
  });

  it('refuses a percent over 100%', () => {
    expect(() =>
      discountLimitSchema.parse({ maxPercentBp: 10001, maxFlatPaise: null }),
    ).toThrow();
  });
});

describe('isDiscountWithinLimit', () => {
  const cashier = DEFAULT_DISCOUNT_LIMITS.cashier;
  const percent = (value: number, amountPaise: number) =>
    ({ type: 'percent', value, amountPaise }) as const;
  const flat = (amountPaise: number) =>
    ({ type: 'flat', value: amountPaise, amountPaise }) as const;
  const check = (
    subtotalPaise: number,
    ...discounts: ReturnType<typeof flat | typeof percent>[]
  ) =>
    isDiscountWithinLimit(cashier, {
      subtotalPaise,
      discountPaise: discounts.reduce((sum, each) => sum + each.amountPaise, 0),
      discounts,
    });

  it('lets a cashier give 10% but not 15%', () => {
    expect(check(30_000, percent(1000, 3000))).toBe(true);
    expect(check(30_000, percent(1500, 4500))).toBe(false);
  });

  it('lets a cashier give ₹100 flat but not ₹150', () => {
    expect(check(100_000, flat(10_000))).toBe(true);
    expect(check(100_000, flat(15_000))).toBe(false);
  });

  it('keeps rupees within the percent limit', () => {
    expect(check(15_000, flat(10_000))).toBe(false);
  });

  it('adds up the discounts of a bill', () => {
    expect(check(200_000, flat(6000), flat(6000))).toBe(false);
    expect(check(20_000, percent(1000, 1000), percent(500, 500))).toBe(true);
    expect(check(20_000, percent(1000, 2000), flat(100))).toBe(false);
  });

  it('allows a paisa of rounding, and no percent above the limit', () => {
    expect(check(2010, percent(1000, 101), percent(1000, 101))).toBe(true);
    expect(check(0, percent(5000, 0))).toBe(false);
  });

  it('gives nothing without a limit, but needs none for no discount', () => {
    const bill = { subtotalPaise: 1000, discountPaise: 100 };

    expect(
      isDiscountWithinLimit(undefined, { ...bill, discounts: [flat(100)] }),
    ).toBe(false);
    expect(isDiscountWithinLimit(undefined, { ...bill, discounts: [] })).toBe(
      true,
    );
  });
});

describe('calculatePointsEarned', () => {
  it('earns nothing while points are off (the default)', () => {
    expect(
      calculatePointsEarned(DEFAULT_CUSTOMER_POINTS, {
        totalPaise: 38900,
        taxableValuePaise: 37000,
      }),
    ).toBe(0);
  });

  it('earns whole points, rounded down, once switched on', () => {
    const on = { ...DEFAULT_CUSTOMER_POINTS, enabled: true };

    expect(
      calculatePointsEarned(on, {
        totalPaise: 38900,
        taxableValuePaise: 37000,
      }),
    ).toBe(3);
    expect(
      calculatePointsEarned(
        { ...on, earnOn: 'taxable_value' },
        { totalPaise: 38900, taxableValuePaise: 37000 },
      ),
    ).toBe(3);
    expect(
      calculatePointsEarned(on, { totalPaise: 9900, taxableValuePaise: 9429 }),
    ).toBe(0);
  });
});

describe('getUncappedPercentBp', () => {
  it('is the smallest percent saved, and nothing when that is zero', () => {
    const none = { maxPercentBp: 0, maxFlatPaise: 0 };
    const { manager, cashier } = DEFAULT_DISCOUNT_LIMITS;

    expect(getUncappedPercentBp({ manager, cashier })).toBe(1000);
    expect(getUncappedPercentBp({ manager, cashier: none })).toBe(0);
    expect(getUncappedPercentBp({})).toBe(0);
  });
});
