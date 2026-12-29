import { z } from 'zod';

import { PIN_PATTERN } from './auth';
import type { TDiscountType } from './money/discount';
import { MAX_AMOUNT_PAISE } from './schemas/limits';

// Discounts on an open bill (docs/specs/billing-discounts.md).

const approver = {
  approverStaffId: z.uuid().optional(),
  approverPin: z.string().regex(PIN_PATTERN).optional(),
};

export const addDiscountBodySchema = z
  .strictObject({
    /** Made on the device. */
    id: z.uuid(),
    /** Left out for the whole bill. */
    lineId: z.uuid().optional(),
    type: z.enum(['percent', 'flat']),
    /** percent: basis points; flat: paise. */
    value: z.number().int().positive().max(MAX_AMOUNT_PAISE),
    reason: z.string().trim().min(1).max(200),
    ...approver,
  })
  .refine((body) => body.type !== 'percent' || body.value <= 10_000, {
    message: 'At most 100%.',
    path: ['value'],
  });

export const removeDiscountBodySchema = z.strictObject(approver);

export type TAddDiscountBody = z.infer<typeof addDiscountBodySchema>;
export type TRemoveDiscountBody = z.infer<typeof removeDiscountBodySchema>;

export interface IOrderDiscount {
  id: string;
  /** Empty for the whole bill. */
  lineId: string | null;
  type: TDiscountType;
  value: number;
  /** A large percent takes off no more than this (decision 195). Empty when it has no cap. */
  capPaise: number | null;
  /** What it takes off the bill as it is now. */
  amountPaise: number;
  reason: string;
  givenBy: { id: string; name: string };
  approvedBy: { id: string; name: string } | null;
}
