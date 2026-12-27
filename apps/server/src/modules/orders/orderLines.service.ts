import {
  MAX_AMOUNT_PAISE,
  resolveVariantPricePaise,
  type IOrder,
  type IStaffContext,
  type TAddOrderLineBody,
  type TOrderType,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import { idReused } from '../../lib/ownIds';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { assertDishAvailable } from '../menu/availability.service';
import {
  assertOrderOpen,
  readBranchOrder,
  recordOrderChange,
} from './billChange';
import { readAddonPicks, readComboPicks, toLineName } from './linePicks';
import { presentOrder } from './orderReader';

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
  const { branchId } = actor;

  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, branchId);

    // Before the closed and dish checks, which a resend of a saved line could now fail
    const known = await tx.orderLine.findUnique({
      where: { id: body.lineId },
      select: { orderId: true },
    });

    if (known) {
      if (known.orderId !== orderId) throw idReused();

      return { order: presentOrder(row), isNew: false };
    }

    assertOrderOpen(row);

    const variant = await findDish(tx, body.variantId);
    const { item } = variant;

    const addons = await readAddonPicks(tx, item.id, body.addons);
    const choices = await readComboPicks(tx, item, body.choices);

    await assertDishAvailable(tx, branchId, item.id, new Date(), body.choices);

    const unitPricePaise =
      (await readPrice(tx, variant, {
        branchId,
        orderType: row.orderType as TOrderType,
      })) +
      addons.extraPaise +
      choices.extraPaise;

    if (unitPricePaise > MAX_AMOUNT_PAISE) {
      throw new AppError(400, 'validation.failed', 'The price is too high.');
    }

    // Without regular GST the bill is a bill of supply, with no tax (rule BE-16)
    const line = {
      id: body.lineId,
      orderId,
      variantId: variant.id,
      categoryId: item.categoryId,
      itemName: toLineName(item, variant.name),
      unitPricePaise,
      taxRateBp: row.gstScheme === 'regular' ? item.taxRate.rateBp : 0,
      quantity: body.quantity,
      note: body.note || null,
    };

    await tx.orderLine.create({
      data: {
        ...line,
        addons: { create: addons.rows },
        choices: { create: choices.rows },
      },
    });

    const order = await recordOrderChange(tx, actor, {
      orderId,
      action: 'order.line.add',
      event: 'bill.item_added',
      after: { ...line, addons: addons.rows, choices: choices.rows },
    });

    return { order, isNew: true };
  });
}
