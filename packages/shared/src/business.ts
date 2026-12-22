import { z } from 'zod';

import { fssaiNumberSchema, gstinSchema, phoneSchema } from './schemas/limits';
import { taxRateSchema } from './schemas/menu';

// The restaurant's details that print on bills and GST reports, and its GST rates
// (docs/specs/settings-business-tax-numbering.md). Each save sends the whole document, with null
// for a field that is empty.

/** The most a GST rate can be, in basis points (28%). */
export const MAX_TAX_RATE_BP = 2800;
export const MAX_TAX_RATES = 20;

/** `name@bank`, like `savora@okicici`. */
const upiIdSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9]{2,32}$/,
    'Use an id like name@bank.',
  );

export const saveBusinessBodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  /** What prints at the top of a bill. Null means the name. */
  nameOnBills: z.string().trim().min(1).max(80).nullable(),
  gstin: gstinSchema.nullable(),
});

export type TSaveBusinessBody = z.infer<typeof saveBusinessBodySchema>;

export const saveBranchBodySchema = z.object({
  name: z.string().trim().min(1).max(60),
  address: z.string().trim().min(1).max(300),
  city: z.string().trim().min(1).max(60),
  state: z.string().trim().min(1).max(40),
  pinCode: z.string().regex(/^\d{6}$/, 'A PIN code is 6 digits.'),
  phone: phoneSchema,
  email: z.email().max(120).nullable(),
  fssaiNo: fssaiNumberSchema.nullable(),
  upiId: upiIdSchema.nullable(),
});

export type TSaveBranchBody = z.infer<typeof saveBranchBodySchema>;

export const saveTaxRatesBodySchema = z
  .object({
    rates: z
      .array(
        taxRateSchema.extend({
          rateBp: z.number().int().min(0).max(MAX_TAX_RATE_BP),
        }),
      )
      .min(
        1,
        'Keep at least one GST rate. Use 0% if the restaurant charges no GST.',
      )
      .max(MAX_TAX_RATES),
  })
  .refine(
    ({ rates }) => new Set(rates.map((rate) => rate.id)).size === rates.length,
    { message: 'Each rate needs its own id.', path: ['rates'] },
  )
  .refine(
    ({ rates }) =>
      new Set(rates.map((rate) => rate.name.toLowerCase())).size ===
      rates.length,
    { message: 'Each rate needs its own name.', path: ['rates'] },
  );

export type TSaveTaxRatesBody = z.infer<typeof saveTaxRatesBodySchema>;

export interface IBranch {
  id: string;
  name: string;
  code: string;
  address: string | null;
  city: string | null;
  state: string | null;
  pinCode: string | null;
  phone: string | null;
  email: string | null;
  fssaiNo: string | null;
  upiId: string | null;
}

/** The business, with the branch of the person who asked (one branch in version 1). */
export interface IBusiness {
  id: string;
  name: string;
  nameOnBills: string | null;
  gstin: string | null;
  logo: string | null;
  branch: IBranch;
}

export interface ITaxRate {
  id: string;
  name: string;
  rateBp: number;
}

export interface INumberingPreview {
  nextBillNo: string;
  nextKotNo: string;
}

/** What `business.changed` carries: which part changed, so a screen asks for it again. */
export interface IBusinessChangedPayload {
  kind: 'business' | 'branch' | 'tax_rates';
}
