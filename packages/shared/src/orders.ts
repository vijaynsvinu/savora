import { z } from 'zod';

import type { IOrderDiscount } from './discounts';

import { MAX_COMBO_GROUPS } from './combos';
import { MAX_ADDON_GROUPS_PER_ITEM } from './menu';
import type { IBillTotals } from './money/billTotals';
import type { TOrderLineStatus } from './rules/lifecycles';
import { dishQuantitySchema, phoneSchema } from './schemas/limits';
import type { TTaxSetup } from './settings';
import type { TOrderStatus, TOrderType, TTokenKind } from './status';

// Bills being built (docs/specs/billing-new-bill.md).

/** Made on the device, so sending the same bill again is safe. */
const id = z.uuid();

export const createOrderBodySchema = z.discriminatedUnion('orderType', [
  z.strictObject({
    id,
    orderType: z.literal('table'),
    tableId: z.uuid(),
    guests: z.number().int().min(1).max(99).optional(),
  }),
  z.strictObject({
    id,
    orderType: z.literal('token'),
    guests: z.number().int().min(1).max(99).optional(),
  }),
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

// The most the menu can ask for: every group, each at the highest maximum a group can have (20)
export const MAX_LINE_ADDONS = MAX_ADDON_GROUPS_PER_ITEM * 20;
export const MAX_LINE_CHOICES = MAX_COMBO_GROUPS * 20;

/** One dish onto a bill, with what the guest picked. */
export const addOrderLineBodySchema = z.strictObject({
  /** Made on the device, so sending the same line again adds it once. */
  lineId: z.uuid(),
  variantId: z.uuid(),
  quantity: dishQuantitySchema,
  note: z.string().trim().max(200).optional(),
  /** Each add-on once, with how many of it. */
  addons: z
    .array(
      z.strictObject({
        addonId: z.uuid(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .max(MAX_LINE_ADDONS)
    .refine(
      (picks) => new Set(picks.map((p) => p.addonId)).size === picks.length,
      {
        message: 'An add-on can be listed once. Raise its quantity instead.',
      },
    )
    .default([]),
  /** ComboChoiceOption ids. */
  choices: z.array(z.uuid()).max(MAX_LINE_CHOICES).default([]),
});

/** Absolute values, so sending a change again changes nothing. A null or empty note clears it. */
export const updateOrderLineBodySchema = z
  .strictObject({
    quantity: dishQuantitySchema.optional(),
    note: z.string().trim().max(200).nullable().optional(),
  })
  .refine((body) => body.quantity !== undefined || body.note !== undefined, {
    message: 'Nothing to change.',
  });

export type TUpdateOrderLineBody = z.infer<typeof updateOrderLineBodySchema>;
export type TAddOrderLineBody = z.infer<typeof addOrderLineBodySchema>;
/** What a screen sends: add-ons and choices can be left out. */
export type TAddOrderLineRequest = z.input<typeof addOrderLineBodySchema>;

export const OPEN_ORDER_STATUSES = ['open', 'held'] as const;

/** `?status=open,held`, which is also what leaving it out means. */
export const listOpenOrdersQuerySchema = z.strictObject({
  status: z
    .string()
    .default(OPEN_ORDER_STATUSES.join(','))
    .transform((text) => text.split(','))
    .pipe(z.array(z.enum(OPEN_ORDER_STATUSES)).min(1)),
});

export type TOpenOrderStatus = (typeof OPEN_ORDER_STATUSES)[number];

/** One chip of the open bills strip. The screen words it, in its own language. */
export interface IOrderSummary {
  id: string;
  orderType: TOrderType;
  status: TOpenOrderStatus;
  table: { id: string; label: string } | null;
  tokenNo: number | null;
  tokenKind: TTokenKind | null;
  /** Delivery only. Live events carry no customer, so the list is where a screen gets it. */
  customerName: string | null;
  totalPaise: number;
  /** Dishes on the bill, and how many of them the kitchen has not had. */
  itemCount: number;
  unsentCount: number;
  createdAt: string;
  updatedAt: string;
}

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
  /** For customer.manage, or bill.create on a delivery. Never on a live event. */
  customer: { id: string | null; name: string | null; phone: string } | null;
  deliveryAddress: string | null;
  lines: IOrderLine[];
  discounts: IOrderDiscount[];
  totals: IBillTotals;
  /** The tax settings the bill was opened with, for a screen's own preview. */
  tax: TTaxSetup;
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
