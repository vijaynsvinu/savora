import { divideAndRound } from './money';

// GST for one tax rate. Rates are in basis points, so 5% is 500.
// CGST and SGST are always equal, because both are half of the GST.

/**
 * exclusive: the menu price has no tax, tax is added on top.
 * inclusive: the menu price already holds the tax.
 */
export type TPriceMode = 'exclusive' | 'inclusive';

export interface IGstAmounts {
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
}

export const calculateGstForExclusiveAmount = (
  taxableValuePaise: number,
  rateBasisPoints: number,
): IGstAmounts => {
  // Half the rate for each of CGST and SGST, so the two are always equal
  const halfTaxPaise = divideAndRound(
    taxableValuePaise * rateBasisPoints,
    20000,
  );

  return {
    taxableValuePaise,
    cgstPaise: halfTaxPaise,
    sgstPaise: halfTaxPaise,
  };
};

export const calculateGstForInclusiveAmount = (
  inclusiveAmountPaise: number,
  rateBasisPoints: number,
): IGstAmounts => {
  let taxableValuePaise = divideAndRound(
    inclusiveAmountPaise * 10000,
    10000 + rateBasisPoints,
  );
  let taxPaise = inclusiveAmountPaise - taxableValuePaise;

  // CGST and SGST must be equal, so an odd paisa moves to the taxable value.
  // The customer still pays exactly the menu price.
  if (taxPaise % 2 !== 0) {
    taxableValuePaise += 1;
    taxPaise -= 1;
  }

  return {
    taxableValuePaise,
    cgstPaise: taxPaise / 2,
    sgstPaise: taxPaise / 2,
  };
};

export const calculateGst = (
  amountPaise: number,
  rateBasisPoints: number,
  priceMode: TPriceMode,
): IGstAmounts => {
  if (priceMode === 'inclusive') {
    return calculateGstForInclusiveAmount(amountPaise, rateBasisPoints);
  }

  return calculateGstForExclusiveAmount(amountPaise, rateBasisPoints);
};
