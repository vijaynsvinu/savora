import { describe, expect, it } from 'vitest';

import {
  calculateBillTotals,
  type IBillTotals,
  type IBillTotalsInput,
} from '../../src/money/billTotals';
import { calculateChangePaise } from '../../src/schemas/billing';

// The worked bills in docs/rules/bill-examples.md, one test each. The ids
// (BE-01 and so on) match the headings there. If a number here changes, the
// doc changes in the same pull request, because Vijay checks the doc.

interface IExample {
  id: string;
  title: string;
  input: IBillTotalsInput;
  expected: Omit<
    IBillTotals,
    'gstByRate' | 'lineNetAmountsPaise' | 'pointsUsed' | 'pointsPaise'
  > & {
    lineNetAmountsPaise?: number[];
    gstByRate?: IBillTotals['gstByRate'];
  };
}

const line = (
  unitPricePaise: number,
  quantity: number,
  rateBasisPoints = 500,
  discount?: { type: 'percent' | 'flat'; value: number },
) => ({
  unitPricePaise,
  quantity,
  rateBasisPoints,
  ...(discount && { discount }),
});

const exclusive = {
  priceMode: 'exclusive',
  roundOffMode: 'nearest_rupee',
} as const;
const inclusive = {
  priceMode: 'inclusive',
  roundOffMode: 'nearest_rupee',
} as const;

const EXAMPLES: IExample[] = [
  {
    id: 'BE-01',
    title: 'an everyday table bill, nothing to round',
    input: { lines: [line(8000, 2), line(3000, 2)], ...exclusive },
    expected: {
      subtotalPaise: 22000,
      discountPaise: 0,
      taxableValuePaise: 22000,
      cgstPaise: 550,
      sgstPaise: 550,
      roundOffPaise: 0,
      totalPaise: 23100,
    },
  },
  {
    id: 'BE-02',
    title: 'half paise in the GST round up, then the total rounds to the rupee',
    input: {
      lines: [line(4000, 1), line(3500, 1), line(3000, 1), line(5000, 1)],
      ...exclusive,
    },
    expected: {
      subtotalPaise: 15500,
      discountPaise: 0,
      taxableValuePaise: 15500,
      cgstPaise: 388,
      sgstPaise: 388,
      roundOffPaise: 24,
      totalPaise: 16300,
    },
  },
  {
    id: 'BE-03',
    title: 'the same dishes with prices that include GST',
    input: {
      lines: [line(4000, 1), line(3500, 1), line(3000, 1), line(5000, 1)],
      ...inclusive,
    },
    expected: {
      subtotalPaise: 15500,
      discountPaise: 0,
      taxableValuePaise: 14762,
      cgstPaise: 369,
      sgstPaise: 369,
      roundOffPaise: 0,
      totalPaise: 15500,
    },
  },
  {
    id: 'BE-04',
    title: 'prices with GST, and an odd paisa moves to the taxable value',
    input: { lines: [line(3500, 1)], ...inclusive },
    expected: {
      subtotalPaise: 3500,
      discountPaise: 0,
      taxableValuePaise: 3334,
      cgstPaise: 83,
      sgstPaise: 83,
      roundOffPaise: 0,
      totalPaise: 3500,
    },
  },
  {
    id: 'BE-05',
    title: 'a 10% discount on one line only',
    input: {
      lines: [
        line(24000, 2, 500, { type: 'percent', value: 1000 }),
        line(4500, 4),
      ],
      ...exclusive,
    },
    expected: {
      subtotalPaise: 66000,
      discountPaise: 4800,
      taxableValuePaise: 61200,
      cgstPaise: 1530,
      sgstPaise: 1530,
      roundOffPaise: 40,
      totalPaise: 64300,
      lineNetAmountsPaise: [43200, 18000],
    },
  },
  {
    id: 'BE-06',
    title: 'a flat ₹50 bill discount shared over the lines by their amounts',
    input: {
      lines: [line(26000, 1), line(4500, 2), line(7000, 1)],
      billDiscount: { type: 'flat', value: 5000 },
      ...exclusive,
    },
    expected: {
      subtotalPaise: 42000,
      discountPaise: 5000,
      taxableValuePaise: 37000,
      cgstPaise: 925,
      sgstPaise: 925,
      roundOffPaise: 50,
      totalPaise: 38900,
      lineNetAmountsPaise: [22905, 7928, 6167],
    },
  },
  {
    id: 'BE-07',
    title: 'a line discount and a bill discount together',
    input: {
      lines: [
        line(24000, 1, 500, { type: 'flat', value: 2000 }),
        line(15000, 1),
        line(2500, 3),
      ],
      billDiscount: { type: 'percent', value: 1000 },
      ...exclusive,
    },
    expected: {
      subtotalPaise: 46500,
      discountPaise: 6450,
      taxableValuePaise: 40050,
      cgstPaise: 1001,
      sgstPaise: 1001,
      roundOffPaise: 48,
      totalPaise: 42100,
      lineNetAmountsPaise: [19800, 13500, 6750],
    },
  },
  {
    id: 'BE-08',
    title: 'two tax rates on one bill (maths only), the discount split by rate',
    input: {
      lines: [line(16000, 2), line(9900, 1, 1800)],
      billDiscount: { type: 'flat', value: 3000 },
      ...exclusive,
    },
    expected: {
      subtotalPaise: 41900,
      discountPaise: 3000,
      taxableValuePaise: 38900,
      cgstPaise: 1570,
      sgstPaise: 1570,
      roundOffPaise: -40,
      totalPaise: 42000,
      gstByRate: [
        {
          rateBasisPoints: 500,
          taxableValuePaise: 29709,
          cgstPaise: 743,
          sgstPaise: 743,
        },
        {
          rateBasisPoints: 1800,
          taxableValuePaise: 9191,
          cgstPaise: 827,
          sgstPaise: 827,
        },
      ],
    },
  },
  {
    id: 'BE-09',
    title: 'combos: the combo price plus the extra charge of the picked option',
    input: { lines: [line(12000 + 3000, 2), line(12000, 1)], ...exclusive },
    expected: {
      subtotalPaise: 42000,
      discountPaise: 0,
      taxableValuePaise: 42000,
      cgstPaise: 1050,
      sgstPaise: 1050,
      roundOffPaise: 0,
      totalPaise: 44100,
    },
  },
  {
    id: 'BE-10',
    title: 'an add-on is part of the unit price and takes the dish tax rate',
    input: { lines: [line(8000 + 1500, 3), line(3000, 3)], ...exclusive },
    expected: {
      subtotalPaise: 37500,
      discountPaise: 0,
      taxableValuePaise: 37500,
      cgstPaise: 938,
      sgstPaise: 938,
      roundOffPaise: 24,
      totalPaise: 39400,
    },
  },
  {
    id: 'BE-11',
    title: 'a parcel uses the parcel price',
    input: { lines: [line(27000, 2), line(7000, 2)], ...exclusive },
    expected: {
      subtotalPaise: 68000,
      discountPaise: 0,
      taxableValuePaise: 68000,
      cgstPaise: 1700,
      sgstPaise: 1700,
      roundOffPaise: 0,
      totalPaise: 71400,
    },
  },
  {
    id: 'BE-13',
    title: 'a dish cancelled after its KOT is left off the bill',
    input: { lines: [line(4500, 3 - 1), line(24000, 1)], ...exclusive },
    expected: {
      subtotalPaise: 33000,
      discountPaise: 0,
      taxableValuePaise: 33000,
      cgstPaise: 825,
      sgstPaise: 825,
      roundOffPaise: 50,
      totalPaise: 34700,
    },
  },
  {
    id: 'BE-14',
    title: 'a 100% discount makes a ₹0 bill',
    input: {
      lines: [line(8000, 1), line(3000, 1)],
      billDiscount: { type: 'percent', value: 10000 },
      ...exclusive,
    },
    expected: {
      subtotalPaise: 11000,
      discountPaise: 11000,
      taxableValuePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      roundOffPaise: 0,
      totalPaise: 0,
    },
  },
  {
    id: 'BE-15a',
    title: 'round-off up by 4 paise',
    input: { lines: [line(9900, 1)], ...exclusive },
    expected: {
      subtotalPaise: 9900,
      discountPaise: 0,
      taxableValuePaise: 9900,
      cgstPaise: 248,
      sgstPaise: 248,
      roundOffPaise: 4,
      totalPaise: 10400,
    },
  },
  {
    id: 'BE-15b',
    title: 'round-off down by 26 paise',
    input: { lines: [line(4500, 1)], ...exclusive },
    expected: {
      subtotalPaise: 4500,
      discountPaise: 0,
      taxableValuePaise: 4500,
      cgstPaise: 113,
      sgstPaise: 113,
      roundOffPaise: -26,
      totalPaise: 4700,
    },
  },
  {
    id: 'BE-15c',
    title: 'exactly 50 paise goes up',
    input: { lines: [line(1000, 1)], ...exclusive },
    expected: {
      subtotalPaise: 1000,
      discountPaise: 0,
      taxableValuePaise: 1000,
      cgstPaise: 25,
      sgstPaise: 25,
      roundOffPaise: 50,
      totalPaise: 1100,
    },
  },
  {
    id: 'BE-16',
    title: 'no GSTIN: a bill of supply with no tax',
    input: { lines: [line(18000, 2, 0), line(3000, 2, 0)], ...exclusive },
    expected: {
      subtotalPaise: 42000,
      discountPaise: 0,
      taxableValuePaise: 42000,
      cgstPaise: 0,
      sgstPaise: 0,
      roundOffPaise: 0,
      totalPaise: 42000,
    },
  },
  {
    id: 'BE-17',
    title: 'prices with GST and a 5% bill discount',
    input: {
      lines: [line(26000, 2), line(4500, 4), line(5000, 2)],
      billDiscount: { type: 'percent', value: 500 },
      ...inclusive,
    },
    expected: {
      subtotalPaise: 80000,
      discountPaise: 4000,
      taxableValuePaise: 72382,
      cgstPaise: 1809,
      sgstPaise: 1809,
      roundOffPaise: 0,
      totalPaise: 76000,
      lineNetAmountsPaise: [49400, 17100, 9500],
    },
  },
  {
    id: 'BE-18',
    title: 'a free dish is a 100% line discount, not a ₹0 price',
    input: {
      lines: [
        line(19900, 3),
        line(5000, 1, 500, { type: 'percent', value: 10000 }),
      ],
      ...exclusive,
    },
    expected: {
      subtotalPaise: 64700,
      discountPaise: 5000,
      taxableValuePaise: 59700,
      cgstPaise: 1493,
      sgstPaise: 1493,
      roundOffPaise: 14,
      totalPaise: 62700,
      lineNetAmountsPaise: [59700, 0],
    },
  },
];

describe('worked bill examples (docs/rules/bill-examples.md)', () => {
  it.each(EXAMPLES)('$id $title', ({ input, expected }) => {
    expect(calculateBillTotals(input)).toMatchObject(expected);
  });

  it('every example keeps CGST equal to SGST and adds up to its total', () => {
    for (const { input } of EXAMPLES) {
      const totals = calculateBillTotals(input);

      expect(totals.cgstPaise).toBe(totals.sgstPaise);
      expect(
        totals.taxableValuePaise +
          totals.cgstPaise +
          totals.sgstPaise +
          totals.roundOffPaise,
      ).toBe(totals.totalPaise);
      expect(Math.abs(totals.roundOffPaise)).toBeLessThanOrEqual(50);
    }
  });
});

describe('BE-12 a split payment on the BE-06 bill', () => {
  it('cash part plus UPI part is exactly the total, and change is not income', () => {
    const totalPaise = 38900;
    const cash = {
      method: 'cash',
      amountPaise: 20000,
      tenderedPaise: 50000,
    } as const;
    const upi = {
      method: 'upi',
      amountPaise: totalPaise - cash.amountPaise,
      tenderedPaise: null,
    } as const;

    expect(cash.amountPaise + upi.amountPaise).toBe(totalPaise);
    expect(calculateChangePaise(cash)).toBe(30000);
    expect(calculateChangePaise(upi)).toBe(0);
  });
});

describe('BE-19: a bill paid partly with points', () => {
  const bill = {
    lines: [line(20_000, 1), line(10_000, 1, 1800)],
    points: { available: 120, valuePaise: 100 },
    ...exclusive,
  };

  it('takes the points off before GST, shared by amount', () => {
    expect(calculateBillTotals(bill)).toMatchObject({
      subtotalPaise: 30_000,
      discountPaise: 0,
      pointsUsed: 120,
      pointsPaise: 12_000,
      lineNetAmountsPaise: [12_000, 6_000],
      taxableValuePaise: 18_000,
      totalPaise: 19_700,
    });
  });

  it('uses only what is left after a line and a bill discount', () => {
    const totals = calculateBillTotals({
      lines: [line(20_000, 1, 500, { type: 'flat', value: 5_000 })],
      billDiscount: { type: 'percent', value: 1000 },
      points: { available: 500, valuePaise: 100 },
      ...inclusive,
    });

    expect(totals).toMatchObject({
      discountPaise: 6_500,
      pointsUsed: 135,
      pointsPaise: 13_500,
      totalPaise: 0,
    });
  });
});
