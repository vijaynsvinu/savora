import { describe, expect, it } from 'vitest';

import {
  calculateGst,
  calculateGstForExclusiveAmount,
  calculateGstForInclusiveAmount,
} from '../../src/money/tax';

describe('calculateGstForExclusiveAmount', () => {
  it('adds half the rate as CGST and half as SGST', () => {
    expect(calculateGstForExclusiveAmount(9000, 500)).toEqual({
      taxableValuePaise: 9000,
      cgstPaise: 225,
      sgstPaise: 225,
    });
    expect(calculateGstForExclusiveAmount(1000, 1800)).toEqual({
      taxableValuePaise: 1000,
      cgstPaise: 90,
      sgstPaise: 90,
    });
  });

  it('rounds each half to the nearest paisa', () => {
    // 1010 at 5% is 25.25 for each half
    expect(calculateGstForExclusiveAmount(1010, 500).cgstPaise).toBe(25);
    // 10 at 5% is 0.25 for each half
    expect(calculateGstForExclusiveAmount(10, 500).cgstPaise).toBe(0);
    // 30 at 5% is 0.75 for each half
    expect(calculateGstForExclusiveAmount(30, 500).cgstPaise).toBe(1);
  });

  it('gives no tax at a zero rate', () => {
    expect(calculateGstForExclusiveAmount(9000, 0)).toEqual({
      taxableValuePaise: 9000,
      cgstPaise: 0,
      sgstPaise: 0,
    });
  });
});

describe('calculateGstForInclusiveAmount', () => {
  it('takes the tax out of a price that already holds it', () => {
    expect(calculateGstForInclusiveAmount(10500, 500)).toEqual({
      taxableValuePaise: 10000,
      cgstPaise: 250,
      sgstPaise: 250,
    });
  });

  it('moves an odd paisa to the taxable value so CGST equals SGST', () => {
    // 100 at 5% inclusive: tax would be 5 paise, so 1 goes to the taxable value
    expect(calculateGstForInclusiveAmount(100, 500)).toEqual({
      taxableValuePaise: 96,
      cgstPaise: 2,
      sgstPaise: 2,
    });
  });

  it('gives no tax at a zero rate', () => {
    expect(calculateGstForInclusiveAmount(9000, 0)).toEqual({
      taxableValuePaise: 9000,
      cgstPaise: 0,
      sgstPaise: 0,
    });
  });

  it('always adds back to the price, with CGST equal to SGST', () => {
    for (const rateBasisPoints of [0, 250, 500, 1200, 1800, 2800]) {
      for (let amountPaise = 0; amountPaise <= 3000; amountPaise++) {
        const gst = calculateGstForInclusiveAmount(
          amountPaise,
          rateBasisPoints,
        );

        expect(gst.cgstPaise).toBe(gst.sgstPaise);
        expect(gst.taxableValuePaise + gst.cgstPaise + gst.sgstPaise).toBe(
          amountPaise,
        );
      }
    }
  });
});

describe('calculateGst', () => {
  it('picks the calculation from the price mode', () => {
    expect(calculateGst(10500, 500, 'inclusive')).toEqual(
      calculateGstForInclusiveAmount(10500, 500),
    );
    expect(calculateGst(10000, 500, 'exclusive')).toEqual(
      calculateGstForExclusiveAmount(10000, 500),
    );
  });
});
