import { z } from 'zod';

import { PIN_PATTERN } from './auth';
import type { IBill } from './bills';
import type { IOrder } from './orders';

// Cancelling a paid bill or a running order (docs/specs/billing-bill-changes.md).

const cancelFields = {
  /** Made on the device: a resend cancels once. */
  requestId: z.uuid(),
  /** One of the owner's list in the billing rules. */
  reason: z.string().trim().min(1).max(60),
  note: z.string().trim().max(200).optional(),
  /** The manager, when the person lacks bill.cancel. */
  approverStaffId: z.uuid().optional(),
  approverPin: z.string().regex(PIN_PATTERN).optional(),
};

const hasNoteForOther = (body: { reason: string; note?: string }) =>
  body.reason !== 'Other' || Boolean(body.note);
const noteNeeded = { message: 'Type a note', path: ['note'] };

export const cancelOrderBodySchema = z
  .strictObject(cancelFields)
  .refine(hasNoteForOther, noteNeeded);

export const cancelBillBodySchema = z
  .strictObject({
    ...cancelFields,
    /** Also open a new bill with the same dishes. */
    copy: z.boolean(),
    /** The new bill's id, made on the device. */
    newOrderId: z.uuid().optional(),
  })
  .refine(hasNoteForOther, noteNeeded)
  .refine((body) => !body.copy || body.newOrderId, {
    message: 'Send an id for the new bill',
    path: ['newOrderId'],
  });

export type TCancelOrderBody = z.infer<typeof cancelOrderBodySchema>;
export type TCancelBillBody = z.infer<typeof cancelBillBodySchema>;

export interface ICancelBillResult {
  bill: IBill;
  copy: IOrder | null;
}

export interface IBillCancelledPayload {
  orderId: string;
  /** Null for a running order, which has no bill yet. */
  billId: string | null;
  billNo: string | null;
  reason: string;
  byName: string;
}
