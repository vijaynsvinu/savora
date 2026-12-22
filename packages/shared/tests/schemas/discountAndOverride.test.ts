import { describe, expect, it } from 'vitest';

import { newId } from '../../src/ids';
import { billDiscountSchema } from '../../src/schemas/billing';
import { priceOverrideSchema } from '../../src/schemas/menu';

const discount = {
  id: newId(),
  orderId: newId(),
  billId: null,
  lineId: null,
  type: 'percent',
  value: 1000,
  amountPaise: 5000,
  reason: 'Regular customer',
  givenById: newId(),
  approvedById: null,
};

describe('a saved discount', () => {
  it('allows a percent up to 100% (10000 basis points) and a flat amount above that number', () => {
    expect(billDiscountSchema.safeParse(discount).success).toBe(true);
    expect(
      billDiscountSchema.safeParse({ ...discount, value: 10_000 }).success,
    ).toBe(true);
    expect(
      billDiscountSchema.safeParse({ ...discount, type: 'flat', value: 50_000 })
        .success,
    ).toBe(true);
  });

  it('refuses a percent above 100%, which calculateBillTotals could not total', () => {
    const result = billDiscountSchema.safeParse({ ...discount, value: 10_001 });

    expect(result.success).toBe(false);
  });
});

describe('a price override', () => {
  const override = {
    id: newId(),
    variantId: newId(),
    branchId: newId(),
    orderType: null,
    pricePaise: 9000,
  };

  it('needs a branch, an order type, or both', () => {
    expect(priceOverrideSchema.safeParse(override).success).toBe(true);
    expect(
      priceOverrideSchema.safeParse({
        ...override,
        branchId: null,
        orderType: 'table',
      }).success,
    ).toBe(true);
    expect(
      priceOverrideSchema.safeParse({ ...override, branchId: null }).success,
    ).toBe(false);
  });
});
