import { z } from 'zod';

import { phoneSchema } from './schemas/limits';

// Customers on a bill (docs/specs/billing-customers-and-points.md). The phone number is the key.
// Visits and points change only when a bill is paid.

export const lookupCustomerQuerySchema = z.object({ phone: phoneSchema });

export const setOrderCustomerBodySchema = z.strictObject({
  phone: phoneSchema,
  name: z.string().trim().max(80).optional(),
});

export type TSetOrderCustomerBody = z.infer<typeof setOrderCustomerBodySchema>;

export interface ICustomerCard {
  id: string;
  phone: string;
  name: string | null;
  /** Visits already paid for, so this one is the next. */
  visitCount: number;
  pointsBalance: number;
  /** The dish on most of their last 10 paid bills. */
  usualDish: string | null;
  lastVisitAt: string | null;
}

export type TCustomerPointsReason =
  'earned' | 'used' | 'bill_cancelled' | 'adjusted';

export interface ICustomerPointsRow {
  id: string;
  /** Plus when earned, minus when used or taken back. */
  points: number;
  reason: TCustomerPointsReason;
  billNo: string | null;
  createdAt: string;
}
