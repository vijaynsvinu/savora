import { z } from 'zod';

// Upper limits for every money, quantity and percent field (decisions.md,
// sign in 12), so a typing mistake can never reach a number the maths can't
// hold. API body schemas use these with `.max(...)`.

/** ₹1 crore, the most one amount may be. */
export const MAX_AMOUNT_PAISE = 1_000_000_000;
/** 1,000 kg (or litres, or pieces) in thousandths of a base unit. */
export const MAX_QUANTITY_MILLI = 1_000_000_000;
/** 100%. */
export const MAX_PERCENT_BP = 10_000;
/** Whole dishes on one bill line. */
export const MAX_DISH_QUANTITY = 999;

export const amountPaiseSchema = z.number().int().min(0).max(MAX_AMOUNT_PAISE);
export const quantityMilliSchema = z
  .number()
  .int()
  .min(0)
  .max(MAX_QUANTITY_MILLI);
export const percentBpSchema = z.number().int().min(0).max(MAX_PERCENT_BP);
export const dishQuantitySchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_DISH_QUANTITY);

export const MAX_SHORT_CODE_LENGTH = 8;
/** The longest name of a dish or a combo. */
export const MAX_ITEM_NAME_LENGTH = 80;

/** A short code typed at billing: letters and digits, up to 8. */
export const shortCodeSchema = z
  .string()
  .regex(
    new RegExp(`^[A-Z0-9]{1,${MAX_SHORT_CODE_LENGTH}}$`),
    'Use 1 to 8 capital letters or digits.',
  );

/** An Indian mobile number, 10 digits, stored without +91. */
export const phoneSchema = z
  .string()
  .regex(/^[6-9]\d{9}$/, 'Use a 10 digit mobile number.');

/** A GSTIN: 2 digit state code, 10 character PAN, entity number, Z, check character. */
export const gstinSchema = z
  .string()
  .regex(
    /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
    'A GSTIN is 15 characters, like 29ABCDE1234F1Z5.',
  );

/** An FSSAI licence or registration number is 14 digits. */
export const fssaiNumberSchema = z
  .string()
  .regex(/^\d{14}$/, 'An FSSAI number is 14 digits.');
