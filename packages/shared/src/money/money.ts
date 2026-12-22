// Money helpers. Money is always a whole number of paise (100 paise = 1 rupee).
// The API checks money with Zod at the door. The helpers that share paise out
// or print them also refuse a value that is not a safe whole number, so a bug
// elsewhere stops loudly instead of printing or saving a wrong amount.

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

  // Past 2^53 the division below would be off by a paisa without any error
  if (
    !Number.isSafeInteger(numerator) ||
    !Number.isSafeInteger(denominator) ||
    denominator === 0 ||
    !Number.isSafeInteger(2 * absoluteNumerator + absoluteDenominator)
  ) {
    throw new Error(
      `divideAndRound needs whole numbers it can add exactly and a denominator that is not 0, got ${numerator} / ${denominator}`,
    );
  }

  const quotient = Math.floor(
    (2 * absoluteNumerator + absoluteDenominator) / (2 * absoluteDenominator),
  );

  if (quotient === 0) return 0;

  return isNegative ? -quotient : quotient;
};

const assertNonNegativeSafeInteger = (value: number, name: string): void => {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(
      `${name} must be a whole number of 0 or more, got ${value}`,
    );
  }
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
  assertNonNegativeSafeInteger(totalPaise, 'totalPaise');
  weights.forEach((weight) => assertNonNegativeSafeInteger(weight, 'weight'));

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

// Digits with no commas, Western grouping (1,234,567) or Indian grouping (12,34,567)
const RUPEES_PATTERN =
  /^(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.(\d{1,2}))?$/;

/**
 * Reads what a person typed ("90", "90.5", "₹1,234.50") as paise, without
 * floating point. Commas must sit where Indian or Western grouping puts them,
 * so a slip like "1,00" is refused instead of read as ₹100. Returns null when
 * it is not a valid amount.
 */
export const parseRupeesToPaise = (text: string): number | null => {
  const cleaned = text.trim().replace(/^₹\s*/, '');
  const match = RUPEES_PATTERN.exec(cleaned);

  if (!match) return null;

  const rupees = Number((match[1] ?? '').replace(/,/g, ''));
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
  if (!Number.isSafeInteger(paise)) {
    throw new Error(`paise must be a whole number, got ${paise}`);
  }

  const absolutePaise = Math.abs(paise);
  const rupees = String(Math.floor(absolutePaise / 100));
  const remainder = String(absolutePaise % 100).padStart(2, '0');
  const sign = paise < 0 ? '-' : '';

  return `${sign}₹${groupIndianDigits(rupees)}.${remainder}`;
};
