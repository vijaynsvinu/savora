// Money helpers. Money is always a whole number of paise (100 paise = 1 rupee).
// The inputs are whole numbers because the API checks them with Zod at the
// door, so these helpers do not check them again.

/**
 * Divides and rounds to the nearest whole number, with halves going away from
 * zero (2.5 becomes 3, -2.5 becomes -3). Every rounding in the app goes
 * through here, so the same bill always gives the same paise.
 */
export const divideAndRound = (
  numerator: number,
  denominator: number,
): number => {
  const isNegative = numerator < 0 !== denominator < 0;
  const absoluteNumerator = Math.abs(numerator);
  const absoluteDenominator = Math.abs(denominator);

  const quotient = Math.floor(
    (2 * absoluteNumerator + absoluteDenominator) / (2 * absoluteDenominator),
  );

  if (quotient === 0) return 0;

  return isNegative ? -quotient : quotient;
};

/** Rate is in basis points, so 5% is 500. */
export const calculatePercentOfAmount = (
  amountPaise: number,
  rateBasisPoints: number,
): number => {
  return divideAndRound(amountPaise * rateBasisPoints, 10000);
};

/**
 * Splits an amount over several weights so the parts add up exactly to the
 * amount (largest remainder method). Used to share a bill discount across the
 * lines, so each tax rate gets its fair part.
 * Example: 100 paise over [1, 1, 1] gives [34, 33, 33].
 */
export const allocateProportionally = (
  totalPaise: number,
  weights: number[],
): number[] => {
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);

  if (weightSum === 0) return weights.map(() => 0);

  // BigInt, because total times weight can pass the safe integer range
  const total = BigInt(totalPaise);
  const sum = BigInt(weightSum);

  const parts = weights.map((weight, index) => {
    const exact = total * BigInt(weight);

    return { index, share: exact / sum, remainder: exact % sum };
  });

  const allocated = parts.reduce((sum, part) => sum + part.share, 0n);
  let leftoverPaise = Number(total - allocated);

  // The paise left over go to the biggest remainders, earlier lines first
  const partsByRemainder = [...parts].sort((a, b) => {
    if (a.remainder === b.remainder) return a.index - b.index;

    return a.remainder > b.remainder ? -1 : 1;
  });

  for (const part of partsByRemainder) {
    if (leftoverPaise === 0) break;

    part.share += 1n;
    leftoverPaise -= 1;
  }

  return parts.map((part) => Number(part.share));
};

/**
 * Reads what a person typed ("90", "90.5", "₹1,234.50") as paise, without
 * floating point. Returns null when it is not a valid amount.
 */
export const parseRupeesToPaise = (text: string): number | null => {
  const cleaned = text.replace(/[₹,\s]/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);

  if (!match) return null;

  const rupees = Number(match[1]);
  const paise = Number((match[2] ?? '').padEnd(2, '0'));
  const totalPaise = rupees * 100 + paise;

  return Number.isSafeInteger(totalPaise) ? totalPaise : null;
};

// Indian grouping: the last three digits, then groups of two (12,34,567)
const groupIndianDigits = (digits: string): string => {
  if (digits.length <= 3) return digits;

  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);

  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`;
};

/** 123456789 paise becomes "₹12,34,567.89". Always two decimals. */
export const formatMoney = (paise: number): string => {
  const absolutePaise = Math.abs(paise);
  const rupees = String(Math.floor(absolutePaise / 100));
  const remainder = String(absolutePaise % 100).padStart(2, '0');
  const sign = paise < 0 ? '-' : '';

  return `${sign}₹${groupIndianDigits(rupees)}.${remainder}`;
};
