import { z } from 'zod';

import type { IBillTotals } from './money/billTotals';
import type { TOrderLineStatus } from './rules/lifecycles';
import { phoneSchema } from './schemas/limits';
import type { TOrderStatus, TOrderType, TTokenKind } from './status';

// Bills being built (docs/specs/billing-new-bill.md). Adding dishes comes with 4.1c.

/** Made on the device, so sending the same bill again is safe. */
const id = z.uuid();

export const createOrderBodySchema = z.discriminatedUnion('orderType', [
  z.strictObject({
    id,
    orderType: z.literal('table'),
    tableId: z.uuid(),
    guests: z.number().int().min(1).max(99).optional(),
  }),
  z.strictObject({ id, orderType: z.literal('token') }),
  z.strictObject({ id, orderType: z.literal('parcel') }),
  z.strictObject({
    id,
    orderType: z.literal('delivery'),
    customerPhone: phoneSchema,
    customerName: z.string().trim().min(1).max(80),
    deliveryAddress: z.string().trim().min(1).max(300),
  }),
]);

export type TCreateOrderBody = z.infer<typeof createOrderBodySchema>;

export interface IOrderLine {
  id: string;
  variantId: string;
  itemName: string;
  unitPricePaise: number;
  taxRateBp: number;
  quantity: number;
  sentQuantity: number;
  note: string | null;
  status: TOrderLineStatus;
  addons: { name: string; quantity: number; pricePaise: number }[];
  choices: { name: string; extraPricePaise: number }[];
}

export interface IOrder {
  id: string;
  orderType: TOrderType;
  status: TOrderStatus;
  table: { id: string; label: string } | null;
  guests: number | null;
  tokenNo: number | null;
  tokenKind: TTokenKind | null;
  customer: { name: string | null; phone: string } | null;
  deliveryAddress: string | null;
  lines: IOrderLine[];
  totals: IBillTotals;
  /** Items waiting for Send to kitchen. */
  unsentCount: number;
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

/**
 * The payload of the `bill.*` events. They go to many devices, so they carry no customer contact or
 * address: a screen that needs them asks `GET /orders/:orderId`.
 */
export interface IOrderEvent {
  order: Omit<IOrder, 'customer' | 'deliveryAddress'>;
  byName: string;
}

export interface ITableSeated {
  tableId: string;
  orderId: string;
  guests: number | null;
  captainName: string;
}
