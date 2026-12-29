import { calculatePercentOfAmount } from './money';

/**
 * percent: value is in basis points, so 10% is 1000.
 * flat: value is in paise.
 */
export type TDiscountType = 'percent' | 'flat';

export interface IDiscount {
  type: TDiscountType;
  value: number;
  /** The most a percent discount takes off, however big the amount grows. */
  capPaise?: number | null;
}

/** The discount in paise. It never goes above the amount it is taken from. */
export const calculateDiscountPaise = (
  discount: IDiscount,
  amountPaise: number,
): number => {
  const discountPaise =
    discount.type === 'percent'
      ? calculatePercentOfAmount(amountPaise, discount.value)
      : discount.value;

  return Math.max(
    0,
    Math.min(discountPaise, amountPaise, discount.capPaise ?? amountPaise),
  );
};
