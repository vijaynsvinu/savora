import { calculateDiscountPaise, type IDiscount } from './discount';
import { allocateProportionally, divideAndRound } from './money';
import { calculateGst, type TPriceMode } from './tax';

// How a bill total is worked out, in this order:
// 1. Each line: unit price times quantity, minus the line's own discount.
// 2. The bill discount is shared over the lines, by their amounts.
// 3. GST is worked out once for each tax rate, on that rate's total.
// 4. The total is rounded to the nearest rupee, and the difference is the
//    round-off.

/**
 * none: the total is exact paise.
 * nearest_rupee: the total is rounded to a whole rupee (50 paise goes up).
 */
export type TRoundOffMode = 'none' | 'nearest_rupee';

export interface IBillLineInput {
  /** Price of one, with add-ons and combo extras already included. */
  unitPricePaise: number;
  /** Whole number of dishes. */
  quantity: number;
  rateBasisPoints: number;
  discount?: IDiscount;
}

export interface IBillTotalsInput {
  lines: IBillLineInput[];
  billDiscount?: IDiscount;
  priceMode: TPriceMode;
  roundOffMode: TRoundOffMode;
}

export interface IGstByRate {
  rateBasisPoints: number;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
}

export interface IBillTotals {
  /** Before any discount. With inclusive prices this includes the tax. */
  subtotalPaise: number;
  /** Line discounts plus the bill discount. */
  discountPaise: number;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  gstByRate: IGstByRate[];
  /** For each line, its amount after all discounts, in the order given. */
  lineNetAmountsPaise: number[];
}

const assertWholeNumber = (value: number, name: string): void => {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${name} must be a whole number, got ${value}`);
  }
};

const assertInRange = (value: number, name: string, max: number): void => {
  assertWholeNumber(value, name);

  if (value < 0 || value > max) {
    throw new Error(`${name} must be between 0 and ${max}, got ${value}`);
  }
};

const assertDiscount = (discount: IDiscount, name: string): void => {
  // A percent discount is in basis points, so 100% is 10000
  assertInRange(
    discount.value,
    name,
    discount.type === 'percent' ? 10000 : Number.MAX_SAFE_INTEGER,
  );

  if (discount.capPaise !== undefined && discount.capPaise !== null) {
    assertInRange(discount.capPaise, name, Number.MAX_SAFE_INTEGER);
  }
};

const assertBillInput = (input: IBillTotalsInput): void => {
  for (const line of input.lines) {
    assertInRange(
      line.unitPricePaise,
      'unitPricePaise',
      Number.MAX_SAFE_INTEGER,
    );
    assertInRange(line.quantity, 'quantity', Number.MAX_SAFE_INTEGER);
    assertInRange(line.rateBasisPoints, 'rateBasisPoints', 10000);
    assertWholeNumber(line.unitPricePaise * line.quantity, 'line amount');

    if (line.discount) assertDiscount(line.discount, 'discount value');
  }

  if (input.billDiscount) {
    assertDiscount(input.billDiscount, 'bill discount value');
  }
};

const calculateRoundedTotalPaise = (
  totalBeforeRoundOffPaise: number,
  roundOffMode: TRoundOffMode,
): number => {
  if (roundOffMode === 'none') return totalBeforeRoundOffPaise;

  return divideAndRound(totalBeforeRoundOffPaise, 100) * 100;
};

export const calculateBillTotals = (input: IBillTotalsInput): IBillTotals => {
  assertBillInput(input);

  // 1. Line amounts
  let subtotalPaise = 0;
  let lineDiscountsPaise = 0;
  const amountsAfterLineDiscountPaise: number[] = [];

  for (const line of input.lines) {
    const grossPaise = line.unitPricePaise * line.quantity;
    const lineDiscountPaise = line.discount
      ? calculateDiscountPaise(line.discount, grossPaise)
      : 0;

    subtotalPaise += grossPaise;
    lineDiscountsPaise += lineDiscountPaise;
    amountsAfterLineDiscountPaise.push(grossPaise - lineDiscountPaise);
  }

  // 2. Bill discount, shared over the lines
  const amountAfterLineDiscountsPaise = amountsAfterLineDiscountPaise.reduce(
    (sum, amount) => sum + amount,
    0,
  );

  const billDiscountPaise = input.billDiscount
    ? calculateDiscountPaise(input.billDiscount, amountAfterLineDiscountsPaise)
    : 0;

  const billDiscountSharesPaise = allocateProportionally(
    billDiscountPaise,
    amountsAfterLineDiscountPaise,
  );

  const lineNetAmountsPaise = amountsAfterLineDiscountPaise.map(
    (amount, index) => amount - (billDiscountSharesPaise[index] ?? 0),
  );

  // 3. GST for each tax rate
  const netAmountByRate = new Map<number, number>();

  input.lines.forEach((line, index) => {
    const rateTotal = netAmountByRate.get(line.rateBasisPoints) ?? 0;

    netAmountByRate.set(
      line.rateBasisPoints,
      rateTotal + (lineNetAmountsPaise[index] ?? 0),
    );
  });

  const gstByRate: IGstByRate[] = [];

  for (const [rateBasisPoints, netAmountPaise] of netAmountByRate) {
    gstByRate.push({
      rateBasisPoints,
      ...calculateGst(netAmountPaise, rateBasisPoints, input.priceMode),
    });
  }

  gstByRate.sort((a, b) => a.rateBasisPoints - b.rateBasisPoints);

  let taxableValuePaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;

  for (const rate of gstByRate) {
    taxableValuePaise += rate.taxableValuePaise;
    cgstPaise += rate.cgstPaise;
    sgstPaise += rate.sgstPaise;
  }

  // 4. Total and round-off. Taxable value plus tax is the total in both price
  // modes, because with inclusive prices the taxable value is the price minus tax.
  const totalBeforeRoundOffPaise = taxableValuePaise + cgstPaise + sgstPaise;

  const totalPaise = calculateRoundedTotalPaise(
    totalBeforeRoundOffPaise,
    input.roundOffMode,
  );

  return {
    subtotalPaise,
    discountPaise: lineDiscountsPaise + billDiscountPaise,
    taxableValuePaise,
    cgstPaise,
    sgstPaise,
    roundOffPaise: totalPaise - totalBeforeRoundOffPaise,
    totalPaise,
    gstByRate,
    lineNetAmountsPaise,
  };
};
