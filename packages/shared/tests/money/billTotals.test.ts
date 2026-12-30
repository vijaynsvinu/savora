import { describe, expect, it } from 'vitest';

import {
  calculateBillTotals,
  type IBillLineInput,
} from '../../src/money/billTotals';

const masalaDosa = (quantity: number): IBillLineInput => ({
  unitPricePaise: 9000,
  quantity,
  rateBasisPoints: 500,
});

const filterCoffee = (quantity: number): IBillLineInput => ({
  unitPricePaise: 3000,
  quantity,
  rateBasisPoints: 500,
});

describe('calculateBillTotals, tax added on top', () => {
  it('works out an everyday bill and rounds to the rupee', () => {
    const totals = calculateBillTotals({
      lines: [masalaDosa(2), filterCoffee(3)],
      priceMode: 'exclusive',
      roundOffMode: 'nearest_rupee',
    });

    // 18000 + 9000 = 27000, GST 5% = 675 + 675, so 28350 before rounding
    expect(totals).toMatchObject({
      subtotalPaise: 27000,
      discountPaise: 0,
      pointsUsed: 0,
      pointsPaise: 0,
      taxableValuePaise: 27000,
      cgstPaise: 675,
      sgstPaise: 675,
      roundOffPaise: 50,
      totalPaise: 28400,
    });
  });

  it('matches the prototype: a 25 rupee discount, then GST, then round-off', () => {
    const totals = calculateBillTotals({
      lines: [masalaDosa(2), filterCoffee(3)],
      billDiscount: { type: 'flat', value: 2500 },
      priceMode: 'exclusive',
      roundOffMode: 'nearest_rupee',
    });

    // taxable 24500, each half of GST is 612.5 so 613, total 25726 before rounding
    expect(totals).toMatchObject({
      discountPaise: 2500,
      taxableValuePaise: 24500,
      cgstPaise: 613,
      sgstPaise: 613,
      roundOffPaise: -26,
      totalPaise: 25700,
    });
  });

  it('leaves the total exact when round-off is off', () => {
    const totals = calculateBillTotals({
      lines: [masalaDosa(2), filterCoffee(3)],
      priceMode: 'exclusive',
      roundOffMode: 'none',
    });

    expect(totals.roundOffPaise).toBe(0);
    expect(totals.totalPaise).toBe(28350);
  });

  it('groups GST by rate, lowest rate first', () => {
    const totals = calculateBillTotals({
      lines: [
        { unitPricePaise: 20000, quantity: 1, rateBasisPoints: 1800 },
        { unitPricePaise: 10000, quantity: 1, rateBasisPoints: 500 },
      ],
      priceMode: 'exclusive',
      roundOffMode: 'none',
    });

    expect(totals.gstByRate).toEqual([
      {
        rateBasisPoints: 500,
        taxableValuePaise: 10000,
        cgstPaise: 250,
        sgstPaise: 250,
      },
      {
        rateBasisPoints: 1800,
        taxableValuePaise: 20000,
        cgstPaise: 1800,
        sgstPaise: 1800,
      },
    ]);
    expect(totals.totalPaise).toBe(30000 + 500 + 3600);
  });

  it('shares a bill discount over the lines, so each rate gets its part', () => {
    const totals = calculateBillTotals({
      lines: [
        { unitPricePaise: 10000, quantity: 1, rateBasisPoints: 500 },
        { unitPricePaise: 20000, quantity: 1, rateBasisPoints: 1800 },
      ],
      billDiscount: { type: 'percent', value: 1000 },
      priceMode: 'exclusive',
      roundOffMode: 'none',
    });

    expect(totals.discountPaise).toBe(3000);
    expect(totals.lineNetAmountsPaise).toEqual([9000, 18000]);
    expect(totals.gstByRate.map((rate) => rate.cgstPaise)).toEqual([225, 1620]);
  });

  it('takes a line discount before the bill discount', () => {
    const totals = calculateBillTotals({
      lines: [
        {
          unitPricePaise: 10000,
          quantity: 2,
          rateBasisPoints: 500,
          discount: { type: 'percent', value: 1000 },
        },
      ],
      billDiscount: { type: 'flat', value: 1000 },
      priceMode: 'exclusive',
      roundOffMode: 'none',
    });

    // 20000 - 2000 (line) = 18000, minus 1000 (bill) = 17000
    expect(totals.subtotalPaise).toBe(20000);
    expect(totals.discountPaise).toBe(3000);
    expect(totals.lineNetAmountsPaise).toEqual([17000]);
  });

  it('never lets the discount pass the bill amount', () => {
    const totals = calculateBillTotals({
      lines: [masalaDosa(1)],
      billDiscount: { type: 'flat', value: 999999 },
      priceMode: 'exclusive',
      roundOffMode: 'nearest_rupee',
    });

    expect(totals.discountPaise).toBe(9000);
    expect(totals.totalPaise).toBe(0);
  });

  it('gives all zeros for an empty bill', () => {
    expect(
      calculateBillTotals({
        lines: [],
        priceMode: 'exclusive',
        roundOffMode: 'nearest_rupee',
      }),
    ).toEqual({
      subtotalPaise: 0,
      discountPaise: 0,
      pointsUsed: 0,
      pointsPaise: 0,
      taxableValuePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      roundOffPaise: 0,
      totalPaise: 0,
      gstByRate: [],
      lineNetAmountsPaise: [],
    });
  });

  it('adds no tax for a zero rate, such as a business that is not registered', () => {
    const totals = calculateBillTotals({
      lines: [{ unitPricePaise: 9050, quantity: 1, rateBasisPoints: 0 }],
      priceMode: 'exclusive',
      roundOffMode: 'none',
    });

    expect(totals.cgstPaise + totals.sgstPaise).toBe(0);
    expect(totals.totalPaise).toBe(9050);
  });
});

describe('calculateBillTotals, tax inside the price', () => {
  it('keeps the total at the menu price', () => {
    const totals = calculateBillTotals({
      lines: [{ unitPricePaise: 10500, quantity: 1, rateBasisPoints: 500 }],
      priceMode: 'inclusive',
      roundOffMode: 'nearest_rupee',
    });

    expect(totals).toMatchObject({
      subtotalPaise: 10500,
      taxableValuePaise: 10000,
      cgstPaise: 250,
      sgstPaise: 250,
      roundOffPaise: 0,
      totalPaise: 10500,
    });
  });

  it('takes the discount off the price that holds the tax', () => {
    const totals = calculateBillTotals({
      lines: [{ unitPricePaise: 10500, quantity: 2, rateBasisPoints: 500 }],
      billDiscount: { type: 'flat', value: 1050 },
      priceMode: 'inclusive',
      roundOffMode: 'none',
    });

    // 21000 - 1050 = 19950 inclusive, so taxable 19000 and 475 + 475 tax
    expect(totals).toMatchObject({
      taxableValuePaise: 19000,
      cgstPaise: 475,
      sgstPaise: 475,
      totalPaise: 19950,
    });
  });
});

describe('calculateBillTotals, checks on any bill', () => {
  it('always adds up, over many different bills', () => {
    let seed = 987;
    const nextNumber = (max: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % max;
    };
    const rates = [0, 250, 500, 1200, 1800];

    for (let round = 0; round < 400; round++) {
      const lines: IBillLineInput[] = Array.from(
        { length: 1 + nextNumber(5) },
        () => ({
          unitPricePaise: 100 + nextNumber(50000),
          quantity: 1 + nextNumber(9),
          rateBasisPoints: rates[nextNumber(rates.length)] as number,
        }),
      );

      for (const priceMode of ['exclusive', 'inclusive'] as const) {
        const totals = calculateBillTotals({
          lines,
          billDiscount: { type: 'percent', value: nextNumber(3000) },
          priceMode,
          roundOffMode: 'nearest_rupee',
        });

        const lineNetTotal = totals.lineNetAmountsPaise.reduce(
          (sum, amount) => sum + amount,
          0,
        );

        // Discount and line amounts add back to the subtotal
        expect(totals.subtotalPaise - totals.discountPaise).toBe(lineNetTotal);
        // Total is taxable value plus tax plus round-off
        expect(
          totals.taxableValuePaise +
            totals.cgstPaise +
            totals.sgstPaise +
            totals.roundOffPaise,
        ).toBe(totals.totalPaise);
        // CGST equals SGST, and the total is a whole rupee
        expect(totals.cgstPaise).toBe(totals.sgstPaise);
        expect(totals.totalPaise % 100).toBe(0);
        expect(Math.abs(totals.roundOffPaise)).toBeLessThanOrEqual(50);
      }
    }
  });

  it('refuses a price or quantity that is not a whole number', () => {
    expect(() =>
      calculateBillTotals({
        lines: [{ unitPricePaise: 90.5, quantity: 1, rateBasisPoints: 500 }],
        priceMode: 'exclusive',
        roundOffMode: 'none',
      }),
    ).toThrow('unitPricePaise must be a whole number');

    expect(() =>
      calculateBillTotals({
        lines: [{ unitPricePaise: 9000, quantity: 1.5, rateBasisPoints: 500 }],
        priceMode: 'exclusive',
        roundOffMode: 'none',
      }),
    ).toThrow('quantity must be a whole number');
  });
});
