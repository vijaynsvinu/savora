import {
  resolveVariantPricePaise,
  type IOrder,
  type IOrderEvent,
  type IStaffContext,
  type TAddOrderLineBody,
  type TOrderType,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { idReused } from '../../lib/ownIds';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { assertDishAvailable } from '../menu/availability.service';
import { readTaxSetup } from '../settings/settings.service';
import { presentOrder, readOrder, toSharedOrder } from './orderReader';

/** The size being sold, with what the line copies from its dish. */
async function findDish(tx: TTx, variantId: string) {
  const variant = await tx.itemVariant.findFirst({
    where: { id: variantId, deletedAt: null, item: { deletedAt: null } },
    select: {
      id: true,
      name: true,
      pricePaise: true,
      item: {
        select: {
          id: true,
          name: true,
          categoryId: true,
          isCombo: true,
          taxRate: { select: { rateBp: true } },
          variants: { where: { deletedAt: null }, select: { id: true } },
          addonGroups: {
            where: {
              deletedAt: null,
              group: { deletedAt: null, minPick: { gt: 0 } },
            },
            select: { id: true },
          },
        },
      },
    },
  });

  if (!variant) {
    throw new AppError(
      409,
      'dish.unavailable',
      'This dish is no longer on the menu.',
    );
  }

  // Refused rather than sold at the wrong price, until picks can be sent
  if (variant.item.isCombo || variant.item.addonGroups.length > 0) {
    throw new AppError(
      400,
      'validation.failed',
      'This dish has choices that cannot be added yet.',
    );
  }

  return variant;
}

/** The price of this size in this branch for this kind of bill. */
async function readPrice(
  tx: TTx,
  variant: { id: string; pricePaise: number },
  context: { branchId: string; orderType: TOrderType },
): Promise<number> {
  const rows = await tx.priceOverride.findMany({
    where: {
      variantId: variant.id,
      deletedAt: null,
      OR: [{ branchId: null }, { branchId: context.branchId }],
    },
  });

  return resolveVariantPricePaise(
    variant,
    rows.map((row) => ({
      ...row,
      orderType: row.orderType as TOrderType | null,
    })),
    context,
  );
}

/**
 * Adds one dish as one line; lines are never merged here. The same line id sent again answers the
 * bill as it is now and writes nothing.
 */
export async function addOrderLine(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  body: TAddOrderLineBody,
): Promise<{ order: IOrder; isNew: boolean }> {
  const { branchId, staffId } = actor;

  return runInTransaction(db, async (tx) => {
    const row = await readOrder(tx, orderId);

    if (!row || row.branchId !== branchId || row.deletedAt) {
      throw new AppError(404, 'request.not_found', 'Bill not found.');
    }

    // Before the closed and dish checks, which a resend of a saved line could now fail
    const known = await tx.orderLine.findUnique({
      where: { id: body.lineId },
      select: { orderId: true },
    });

    if (known) {
      if (known.orderId !== orderId) throw idReused();

      return { order: await presentOrder(tx, row), isNew: false };
    }

    // A held bill still takes dishes (rule CL-10)
    if (row.status === 'billed' || row.status === 'cancelled') {
      throw new AppError(409, 'order.closed', 'This bill is already closed.');
    }

    const variant = await findDish(tx, body.variantId);
    const { item } = variant;

    await assertDishAvailable(tx, branchId, item.id);

    // Without regular GST the bill is a bill of supply, with no tax (rule BE-16)
    const { gstScheme } = await readTaxSetup(tx, branchId);
    const line = {
      id: body.lineId,
      orderId,
      variantId: variant.id,
      categoryId: item.categoryId,
      itemName:
        item.variants.length > 1 ? `${item.name}, ${variant.name}` : item.name,
      unitPricePaise: await readPrice(tx, variant, {
        branchId,
        orderType: row.orderType as TOrderType,
      }),
      taxRateBp: gstScheme === 'regular' ? item.taxRate.rateBp : 0,
      quantity: body.quantity,
      note: body.note || null,
    };

    await tx.orderLine.create({ data: line });
    // A new child row does not touch the bill's own time
    await tx.order.update({
      where: { id: orderId },
      data: { updatedAt: new Date() },
    });

    const order = await presentOrder(tx, (await readOrder(tx, orderId))!);
    const person = await tx.staff.findUniqueOrThrow({
      where: { id: staffId },
      select: { name: true },
    });
    const payload: IOrderEvent = {
      order: toSharedOrder(order),
      byName: person.name,
    };

    // The line only: the whole bill would copy the customer's details into every row
    await writeAuditLog(tx, {
      branchId,
      entity: 'order',
      entityId: orderId,
      action: 'order.line.add',
      userId: staffId,
      after: line,
    });
    await saveAndEmitEvent(tx, {
      branchId,
      type: 'bill.item_added',
      entity: 'order',
      entityId: orderId,
      payload,
      userId: staffId,
    });

    return { order, isNew: true };
  });
}
