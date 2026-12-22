import { describe, expect, it } from 'vitest';

import {
  calculatePointsEarned,
  DEFAULT_BILLING_RULES,
  DEFAULT_CUSTOMER_POINTS,
  DEFAULT_DISCOUNT_LIMITS,
  DEFAULT_LEAVE_RULES,
  discountLimitSchema,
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

  it('lets a cashier give 10% but not 15%', () => {
    expect(
      isDiscountWithinLimit(
        cashier,
        { type: 'percent', value: 1000 },
        3000,
        30000,
      ),
    ).toBe(true);
    expect(
      isDiscountWithinLimit(
        cashier,
        { type: 'percent', value: 1500 },
        4500,
        30000,
      ),
    ).toBe(false);
  });

  it('lets a cashier give ₹100 flat but not ₹150', () => {
    expect(
      isDiscountWithinLimit(
        cashier,
        { type: 'flat', value: 10000 },
        10000,
        100000,
      ),
    ).toBe(true);
    expect(
      isDiscountWithinLimit(
        cashier,
        { type: 'flat', value: 15000 },
        15000,
        200000,
      ),
    ).toBe(false);
  });

  it('stops a flat discount that is more than the percent limit of the bill', () => {
    // ₹100 off a ₹150 bill is 67%: inside the ₹100 flat cap, outside 10%
    expect(
      isDiscountWithinLimit(
        cashier,
        { type: 'flat', value: 10000 },
        10000,
        15000,
      ),
    ).toBe(false);
  });

  it('gives the owner no flat limit, and a role with no limit row nothing', () => {
    expect(
      isDiscountWithinLimit(
        DEFAULT_DISCOUNT_LIMITS.owner,
        { type: 'flat', value: 999_999 },
        999_999,
        999_999,
      ),
    ).toBe(true);
    expect(
      isDiscountWithinLimit(undefined, { type: 'flat', value: 100 }, 100, 1000),
    ).toBe(false);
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
