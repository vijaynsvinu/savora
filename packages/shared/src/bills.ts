import { z } from 'zod';

import type { IOrderDiscount } from './discounts';
import type { IBillTotals } from './money/billTotals';
import type { IOrder, IOrderLine } from './orders';
import type { IPayment } from './payments';
import type { TBillStatus } from './rules/lifecycles';
import type { TOrderType } from './status';

// The numbered GST bill (docs/specs/billing-bill-and-tax.md).

/** The device makes the id, so a resend counts one reprint. */
export const reprintBillBodySchema = z.strictObject({ requestId: z.uuid() });

export type TReprintBillBody = z.infer<typeof reprintBillBodySchema>;

export interface IBill {
  id: string;
  orderId: string;
  /** Like `MN/26-27/00001`. */
  billNo: string;
  status: TBillStatus;
  orderType: TOrderType;
  /** The table's label when the bill was issued. */
  tableLabel: string | null;
  tokenNo: number | null;
  /** The dishes charged, as they were sold. */
  lines: IOrderLine[];
  totals: IBillTotals;
  discounts: IOrderDiscount[];
  payments: IPayment[];
  /** Points the customer earned on this bill. */
  pointsEarned: number;
  customer: IOrder['customer'];
  printCount: number;
  /** The calendar date in India when issued, which the GST invoice carries. */
  invoiceDate: string;
  /** The day it counts in for sales and day close. */
  businessDay: string;
  issuedAt: string;
  issuedBy: { id: string; name: string };
  cancelledAt: string | null;
  cancelReason: string | null;
}
