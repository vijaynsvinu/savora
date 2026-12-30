import { z } from 'zod';

import type { IBill } from './bills';
import { amountPaiseSchema, MAX_AMOUNT_PAISE } from './schemas/limits';
import { paymentMethodSchema, type TPaymentMethod } from './status';

// Paying a bill (docs/specs/billing-payment.md). Payment happens once, with the bill's number.

const positivePaiseSchema = z.number().int().positive().max(MAX_AMOUNT_PAISE);

const paymentLineSchema = z.strictObject({
  method: paymentMethodSchema,
  /** What goes against the bill. */
  amountPaise: positivePaiseSchema,
  /** Cash only: what the guest handed over. */
  tenderedPaise: positivePaiseSchema.optional(),
  /** A UPI or card reference, if the cashier wants one. */
  reference: z.string().trim().max(60).optional(),
});

// A whole card number must never be stored: only its last digits or a slip number
const CARD_NUMBER = /(?:\d[ -]?){13,19}/;

export const payOrderBodySchema = z
  .strictObject({
    /** Made on the device: a resend returns the saved bill. */
    paymentId: z.uuid(),
    /** Empty only for a bill whose total is 0. */
    payments: z.array(paymentLineSchema).max(2),
    /** The total the cashier saw. */
    expectedTotalPaise: amountPaiseSchema,
    print: z.boolean(),
    sendWhatsApp: z.boolean(),
  })
  .refine((body) => body.payments.length > 0 || body.expectedTotalPaise === 0, {
    message: 'Add a payment',
    path: ['payments'],
  })
  .refine(
    (body) =>
      body.payments.every(
        (each) =>
          each.tenderedPaise === undefined ||
          (each.method === 'cash' && each.tenderedPaise >= each.amountPaise),
      ),
    {
      message: 'Cash given is only for cash, and at least the amount',
      path: ['payments'],
    },
  )
  .refine(
    (body) =>
      body.payments.every(
        (each) =>
          each.method !== 'card' || !CARD_NUMBER.test(each.reference ?? ''),
      ),
    { message: 'Type only the last digits of the card', path: ['payments'] },
  )
  .refine(
    (body) =>
      body.payments.length < 2 ||
      ['cash', 'upi'].every((method) =>
        body.payments.some((each) => each.method === method),
      ),
    { message: 'A split is cash plus UPI', path: ['payments'] },
  );

export type TPayOrderBody = z.infer<typeof payOrderBodySchema>;

export interface IPayment {
  id: string;
  method: TPaymentMethod;
  amountPaise: number;
  tenderedPaise: number | null;
  /** Cash only: tendered minus amount. */
  changePaise: number;
  reference: string | null;
}

/** For the screens: the bill closes everywhere. No customer and no reference. */
export interface IPaymentTakenPayload {
  orderId: string;
  billId: string;
  billNo: IBill['billNo'];
  totalPaise: number;
  methods: TPaymentMethod[];
  /** The table that turns free. */
  tableId: string | null;
  tokenNo: number | null;
  /** For "This bill was paid on Counter 2". None for the owner's password sign-in. */
  paidOnDeviceName: string | null;
}
