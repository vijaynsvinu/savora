import { z } from 'zod';

import { uuidSchema } from '../ids';
import { billStatusSchema, orderLineStatusSchema } from '../rules/lifecycles';
import {
  kotLaneSchema,
  kotTypeSchema,
  orderStatusSchema,
  orderTypeSchema,
  paymentMethodSchema,
  tokenKindSchema,
} from '../status';
import { taxSetupSchema } from '../settings';
import {
  amountPaiseSchema,
  dishQuantitySchema,
  MAX_PERCENT_BP,
  percentBpSchema,
  phoneSchema,
} from './limits';

// Billing records as stored, with the field names of the feature plan's data
// model. Prices, names and tax rates are copied onto the order lines (a
// snapshot), so a later menu change never alters a bill.

const isoTime = z.iso.datetime();

export const customerSchema = z.object({
  id: uuidSchema,
  phone: phoneSchema,
  name: z.string().trim().max(80).nullable(),
  visitCount: z.number().int().min(0),
  /** A cached total of the CustomerPoints rows, which can be rebuilt. */
  pointsBalance: z.number().int(),
  lastVisitAt: isoTime.nullable(),
});

export const shiftSchema = z.object({
  id: uuidSchema,
  branchId: uuidSchema,
  openedById: uuidSchema,
  closedById: uuidSchema.nullable(),
  openedAt: isoTime,
  closedAt: isoTime.nullable(),
  openingCashPaise: amountPaiseSchema,
  openingNote: z.string().trim().max(300).nullable(),
  expectedCashPaise: z.number().int().nullable(),
  countedCashPaise: amountPaiseSchema.nullable(),
});

export const orderSchema = z
  .object({
    id: uuidSchema,
    branchId: uuidSchema,
    orderType: orderTypeSchema,
    status: orderStatusSchema,
    tableId: uuidSchema.nullable(),
    guests: z.number().int().min(1).max(99).nullable(),
    tokenNo: z.number().int().min(1).nullable(),
    tokenKind: tokenKindSchema.nullable(),
    customerId: uuidSchema.nullable(),
    customerName: z.string().trim().max(80).nullable(),
    customerPhone: phoneSchema.nullable(),
    deliveryAddress: z.string().trim().max(300).nullable(),
    /** The balance and point value seen when "Use points" was tapped. */
    pointsAvailable: z.number().int().positive().nullable(),
    pointValuePaise: z.number().int().positive().nullable(),
    /** The tax settings when the bill was opened. */
    gstScheme: taxSetupSchema.shape.gstScheme,
    priceMode: taxSetupSchema.shape.priceMode,
    roundOff: taxSetupSchema.shape.roundOff,
    shiftId: uuidSchema,
    createdById: uuidSchema,
    createdAt: isoTime,
  })
  .superRefine((order, ctx) => {
    // Each order type carries what it needs, and nothing that belongs to another type
    if (order.orderType === 'table' && !order.tableId) {
      ctx.addIssue({ code: 'custom', message: 'A table bill needs a table.' });
    }
    if (order.orderType !== 'table' && order.tableId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Only a table bill has a table.',
      });
    }
    if (order.orderType === 'token' && order.tokenNo === null) {
      ctx.addIssue({ code: 'custom', message: 'A token bill needs a number.' });
    }
    if (
      order.orderType === 'delivery' &&
      (!order.customerPhone || !order.deliveryAddress)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'A delivery needs the phone and the address.',
      });
    }
  });

export const orderLineSchema = z
  .object({
    id: uuidSchema,
    orderId: uuidSchema,
    variantId: uuidSchema,
    /** Snapshot, for sales by category. */
    categoryId: uuidSchema,
    /** Snapshot, with the variant name ("Paneer Butter Masala, Full"). */
    // A dish name (80), ", " and a size name (40)
    itemName: z.string().trim().min(1).max(122),
    /** Snapshot. Add-ons and combo extras are already included. */
    unitPricePaise: amountPaiseSchema,
    taxRateBp: percentBpSchema,
    quantity: dishQuantitySchema,
    /** How many were sent to the kitchen. Never more than the quantity. */
    sentQuantity: z.number().int().min(0).max(999),
    note: z.string().trim().max(200).nullable(),
    status: orderLineStatusSchema,
    cancelReason: z.string().trim().max(200).nullable(),
  })
  .refine((line) => line.sentQuantity <= line.quantity, {
    message: 'sentQuantity can not be more than quantity.',
  })
  .refine((line) => line.status === 'active' || line.cancelReason, {
    message: 'A cancelled line needs a reason.',
  });

export const orderLineAddonSchema = z.object({
  id: uuidSchema,
  lineId: uuidSchema,
  addonId: uuidSchema,
  quantity: dishQuantitySchema,
  name: z.string().trim().min(1).max(60),
  pricePaise: amountPaiseSchema,
});

export const orderLineChoiceSchema = z.object({
  id: uuidSchema,
  lineId: uuidSchema,
  comboChoiceOptionId: uuidSchema,
  variantId: uuidSchema,
  // A dish name (80), ", " and a size name (40)
  name: z.string().trim().min(1).max(122),
  extraPricePaise: amountPaiseSchema,
});

export const kotSchema = z.object({
  id: uuidSchema,
  orderId: uuidSchema,
  stationId: uuidSchema,
  kotNo: z.string().trim().min(1).max(16),
  type: kotTypeSchema,
  lane: kotLaneSchema,
  createdAt: isoTime,
  printedAt: isoTime.nullable(),
  startedAt: isoTime.nullable(),
  readyAt: isoTime.nullable(),
  pickedUpAt: isoTime.nullable(),
});

export const kotLineSchema = z.object({
  id: uuidSchema,
  kotId: uuidSchema,
  lineId: uuidSchema,
  quantity: dishQuantitySchema,
  isDone: z.boolean(),
});

export const billSchema = z
  .object({
    id: uuidSchema,
    orderId: uuidSchema,
    branchId: uuidSchema,
    /** Formatted and at most 16 characters, unique in the financial year (GST rule 46). */
    billNo: z.string().regex(/^[A-Za-z0-9/-]{1,16}$/),
    financialYear: z.string().regex(/^\d{4}-\d{2}$/),
    billSeq: z.number().int().positive(),
    businessDay: z.iso.date(),
    invoiceDate: z.iso.date(),
    subtotalPaise: amountPaiseSchema,
    discountPaise: amountPaiseSchema,
    /** Taken off with the customer's points, apart from discounts. */
    pointsPaise: amountPaiseSchema,
    taxableValuePaise: amountPaiseSchema,
    cgstPaise: amountPaiseSchema,
    sgstPaise: amountPaiseSchema,
    roundOffPaise: z.number().int().min(-99).max(99),
    totalPaise: amountPaiseSchema,
    status: billStatusSchema,
    printCount: z.number().int().min(0),
    issuedAt: isoTime,
    cancelledAt: isoTime.nullable(),
    cancelReason: z.string().trim().max(200).nullable(),
    sentOnWhatsAppAt: isoTime.nullable(),
    /** Where it was paid. None for the owner's password sign-in. */
    paidOnDeviceId: uuidSchema.nullable(),
  })
  .refine((bill) => bill.cgstPaise === bill.sgstPaise, {
    message: 'CGST and SGST are always equal.',
  })
  .refine(
    (bill) =>
      bill.taxableValuePaise +
        bill.cgstPaise +
        bill.sgstPaise +
        bill.roundOffPaise ===
      bill.totalPaise,
    { message: 'Taxable value plus tax plus round-off must be the total.' },
  )
  .refine((bill) => bill.status === 'paid' || bill.cancelReason, {
    message: 'A cancelled bill needs a reason.',
  });

/**
 * A discount is given on the open order, before the Bill exists, so it keeps
 * the order id and gets the bill id when the bill is issued
 * (the proposal in docs/specs/billing-discounts.md).
 */
export const billDiscountSchema = z
  .object({
    id: uuidSchema,
    orderId: uuidSchema,
    billId: uuidSchema.nullable(),
    lineId: uuidSchema.nullable(),
    type: z.enum(['percent', 'flat']),
    /** Basis points for percent, paise for flat. */
    value: z.number().int().min(0).max(1_000_000_000),
    capPaise: amountPaiseSchema.nullable().default(null),
    amountPaise: amountPaiseSchema,
    reason: z.string().trim().min(1).max(200),
    givenById: uuidSchema,
    approvedById: uuidSchema.nullable(),
  })
  // calculateBillTotals refuses a percent above 100%, so a saved one must never be above it
  .refine(
    (discount) =>
      discount.type !== 'percent' || discount.value <= MAX_PERCENT_BP,
    {
      message: 'A percent discount cannot be more than 100%',
      path: ['value'],
    },
  );

export const paymentSchema = z
  .object({
    id: uuidSchema,
    billId: uuidSchema,
    method: paymentMethodSchema,
    amountPaise: amountPaiseSchema,
    /** Cash only: what the guest handed over. The change is never stored as income. */
    tenderedPaise: amountPaiseSchema.nullable(),
    reference: z.string().trim().max(60).nullable(),
  })
  .refine(
    (payment) =>
      payment.method === 'cash'
        ? payment.tenderedPaise === null ||
          payment.tenderedPaise >= payment.amountPaise
        : payment.tenderedPaise === null,
    { message: 'Only cash has a tendered amount, and it covers the amount.' },
  );

export const customerPointsSchema = z.object({
  id: uuidSchema,
  customerId: uuidSchema,
  billId: uuidSchema.nullable(),
  /** Plus when earned, minus when used or taken back. */
  points: z.number().int(),
  reason: z.enum(['earned', 'used', 'bill_cancelled', 'adjusted']),
});

export type TCustomer = z.infer<typeof customerSchema>;
export type TShift = z.infer<typeof shiftSchema>;
export type TOrder = z.infer<typeof orderSchema>;
export type TOrderLine = z.infer<typeof orderLineSchema>;
export type TOrderLineAddon = z.infer<typeof orderLineAddonSchema>;
export type TOrderLineChoice = z.infer<typeof orderLineChoiceSchema>;
export type TKot = z.infer<typeof kotSchema>;
export type TKotLine = z.infer<typeof kotLineSchema>;
export type TBill = z.infer<typeof billSchema>;
export type TBillDiscount = z.infer<typeof billDiscountSchema>;
export type TPayment = z.infer<typeof paymentSchema>;
export type TCustomerPoints = z.infer<typeof customerPointsSchema>;

/** The change to hand back for a cash payment. */
export const calculateChangePaise = (
  payment: Pick<TPayment, 'method' | 'amountPaise' | 'tenderedPaise'>,
): number =>
  payment.method === 'cash' && payment.tenderedPaise !== null
    ? payment.tenderedPaise - payment.amountPaise
    : 0;
