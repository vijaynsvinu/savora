import {
  calculateBillTotals,
  calculateDiscountPaise,
  type IOrder,
  type IOrderEvent,
  type IOrderLine,
  type TDiscountType,
  type IStaffContext,
  type TOrderStatus,
  type TOrderType,
  type TTaxSetup,
  type TTokenKind,
} from '@savora/shared';

import type { Prisma } from '../../generated/prisma/client';
import type { TDb } from '../../lib/db';
import type { TTx } from '../../lib/transaction';

// Reads a bill and gives it the shape every screen gets, with its totals.

/** What presentOrder needs of a bill. */
export const ORDER_INCLUDE = {
  table: { select: { id: true, label: true } },
  createdBy: { select: { id: true, name: true } },
  discounts: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      lineId: true,
      type: true,
      value: true,
      capPaise: true,
      reason: true,
      givenBy: { select: { id: true, name: true } },
      approvedBy: { select: { id: true, name: true } },
    },
  },
  lines: {
    where: { deletedAt: null },
    // The device makes the ids, so only the time added gives the order
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      addons: {
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        select: { name: true, quantity: true, pricePaise: true },
      },
      choices: {
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        select: { name: true, extraPricePaise: true },
      },
    },
  },
} satisfies Prisma.OrderInclude;

export async function readOrder(db: TDb | TTx, id: string) {
  return db.order.findUnique({ where: { id }, include: ORDER_INCLUDE });
}

type TOrderRow = NonNullable<Awaited<ReturnType<typeof readOrder>>>;

function toLine(row: TOrderRow['lines'][number]): IOrderLine {
  return {
    id: row.id,
    variantId: row.variantId,
    itemName: row.itemName,
    unitPricePaise: row.unitPricePaise,
    taxRateBp: row.taxRateBp,
    quantity: row.quantity,
    sentQuantity: row.sentQuantity,
    note: row.note,
    // The CHECK in the migration keeps it to the two
    status: row.status as IOrderLine['status'],
    addons: row.addons,
    choices: row.choices,
  };
}

export function presentOrder(row: TOrderRow): IOrder {
  const lines = row.lines.map(toLine);
  // A cancelled dish stays on the list but is not charged or sent
  const active = lines.filter((line) => line.status === 'active');
  // The CHECK in the migration keeps the type to its list
  const rows = row.discounts.map((each) => ({
    ...each,
    type: each.type as TDiscountType,
  }));
  const ofLine = (lineId: string | null) =>
    rows.find((each) => each.lineId === lineId);
  const priced = lines.map((line) => ({
    unitPricePaise: line.unitPricePaise,
    quantity: line.status === 'active' ? line.quantity : 0,
    rateBasisPoints: line.taxRateBp,
    discount: ofLine(line.id),
  }));
  const totals = calculateBillTotals({
    // Every line goes in, so lineNetAmountsPaise lines up with the list
    lines: priced,
    billDiscount: ofLine(null),
    points:
      row.pointsAvailable && row.pointValuePaise
        ? { available: row.pointsAvailable, valuePaise: row.pointValuePaise }
        : undefined,
    // The CHECKs in the migration keep these to the settings' own values
    priceMode: row.priceMode as TTaxSetup['priceMode'],
    roundOffMode: row.roundOff as TTaxSetup['roundOff'],
  });
  // A dish's discount comes off its own amount; what is left of the total is the bill's
  const lineAmounts = new Map(
    lines.map((line, index) => {
      const { discount, unitPricePaise, quantity } = priced[index]!;
      const amount = discount
        ? calculateDiscountPaise(discount, unitPricePaise * quantity)
        : 0;

      return [line.id, amount] as const;
    }),
  );
  const billPaise =
    totals.discountPaise -
    [...lineAmounts.values()].reduce((sum, amount) => sum + amount, 0);
  const discounts = rows.map((each) => ({
    ...each,
    amountPaise: each.lineId ? (lineAmounts.get(each.lineId) ?? 0) : billPaise,
  }));

  return {
    id: row.id,
    // The CHECKs in the migration keep these three to their lists
    orderType: row.orderType as TOrderType,
    status: row.status as TOrderStatus,
    tokenKind: row.tokenKind as TTokenKind | null,
    table: row.table,
    guests: row.guests,
    tokenNo: row.tokenNo,
    customer: row.customerPhone
      ? {
          id: row.customerId,
          name: row.customerName,
          phone: row.customerPhone,
        }
      : null,
    deliveryAddress: row.deliveryAddress,
    lines,
    tax: {
      gstScheme: row.gstScheme as TTaxSetup['gstScheme'],
      priceMode: row.priceMode as TTaxSetup['priceMode'],
      roundOff: row.roundOff as TTaxSetup['roundOff'],
    },
    discounts,
    totals,
    unsentCount: active.reduce(
      (sum, line) => sum + line.quantity - line.sentQuantity,
      0,
    ),
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** The bill without the customer's contact and address, for the live events. */
export function toSharedOrder(order: IOrder): IOrderEvent['order'] {
  const shared: Partial<IOrder> = { ...order };

  delete shared.customer;
  delete shared.deliveryAddress;

  return shared as IOrderEvent['order'];
}

/**
 * The customer's details are for customer.manage. A delivery's are also for bill.create, which
 * opens it and needs the phone and address to deliver it.
 */
export function canSeeCustomer(
  staff: IStaffContext,
  { orderType }: { orderType: TOrderType },
): boolean {
  return (
    staff.permissions.includes('customer.manage') ||
    (orderType === 'delivery' && staff.permissions.includes('bill.create'))
  );
}

export function answerFor(staff: IStaffContext, order: IOrder) {
  return canSeeCustomer(staff, order)
    ? order
    : { ...order, customer: null, deliveryAddress: null };
}
