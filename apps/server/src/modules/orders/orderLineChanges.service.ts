import type {
  IOrder,
  IStaffContext,
  TUpdateOrderLineBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { assertDiscountsStillCovered } from '../discounts/discounts.service';
import { assertDishAvailable } from '../menu/availability.service';
import {
  assertOrderOpen,
  readBranchOrder,
  recordOrderChange,
} from './billChange';
import { presentOrder } from './orderReader';

// Changing and removing lines that are on a bill already.

function lineSent(): AppError {
  return new AppError(
    409,
    'line.sent',
    'This dish has already gone to the kitchen.',
  );
}

/** A removed line is returned too, so that removing it again is recognised. */
async function readLine(tx: TTx, orderId: string, lineId: string) {
  const line = await tx.orderLine.findUnique({
    where: { id: lineId },
    include: {
      addons: { where: { deletedAt: null } },
      choices: { where: { deletedAt: null } },
    },
  });

  if (!line || line.orderId !== orderId) {
    throw new AppError(
      404,
      'request.not_found',
      'Dish not found on this bill.',
    );
  }

  return line;
}

type TLine = Awaited<ReturnType<typeof readLine>>;

function notOnMenu(): AppError {
  return new AppError(
    409,
    'dish.unavailable',
    'This dish is no longer on the menu.',
  );
}

/** The add-ons and combo picks of a line must still be offered, as when it was added. */
async function assertStillOffered(
  tx: TTx,
  itemId: string,
  line: TLine,
): Promise<void> {
  const [addons, options] = await Promise.all([
    tx.addon.count({
      where: {
        id: { in: line.addons.map((row) => row.addonId) },
        deletedAt: null,
        group: {
          deletedAt: null,
          items: { some: { itemId, deletedAt: null } },
        },
      },
    }),
    tx.comboChoiceOption.count({
      where: {
        id: { in: line.choices.map((row) => row.comboChoiceOptionId) },
        deletedAt: null,
        group: { deletedAt: null, comboItemId: itemId },
      },
    }),
  ]);

  if (addons < line.addons.length || options < line.choices.length) {
    throw notOnMenu();
  }
}

/**
 * More of a line is selling more dishes, so it is checked like adding one: the size, the add-ons
 * and combo picks, sold out, hidden and serving times. A pick is checked for the size it was sold
 * with.
 */
async function assertStillSold(
  tx: TTx,
  branchId: string,
  line: TLine,
): Promise<void> {
  const wanted = new Set([
    line.variantId,
    ...line.choices.map((choice) => choice.variantId),
  ]);
  const found = await tx.itemVariant.findMany({
    where: {
      id: { in: [...wanted] },
      deletedAt: null,
      item: { deletedAt: null },
    },
    select: { id: true, itemId: true },
  });
  const dish = found.find((variant) => variant.id === line.variantId);

  if (!dish || found.length < wanted.size) throw notOnMenu();

  await assertStillOffered(tx, dish.itemId, line);
  await assertDishAvailable(
    tx,
    branchId,
    dish.itemId,
    new Date(),
    [],
    found.map((variant) => variant.itemId),
  );
}

/** Sets the quantity or note. Values it already has write nothing, so a resend is harmless. */
export async function updateOrderLine(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  lineId: string,
  body: TUpdateOrderLineBody,
): Promise<IOrder> {
  const { branchId } = actor;

  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, branchId);
    const line = await readLine(tx, orderId, lineId);

    if (line.deletedAt) {
      throw new AppError(404, 'request.not_found', 'This dish was removed.');
    }

    const quantity = body.quantity ?? line.quantity;
    const note = body.note === undefined ? line.note : body.note || null;

    if (quantity === line.quantity && note === line.note) {
      return presentOrder(row);
    }

    assertOrderOpen(row);

    // The kitchen already has its quantity and note
    if (
      line.status !== 'active' ||
      quantity < line.sentQuantity ||
      (note !== line.note && line.sentQuantity > 0)
    ) {
      throw lineSent();
    }

    if (quantity > line.quantity) await assertStillSold(tx, branchId, line);

    await tx.orderLine.update({
      where: { id: lineId },
      data: { quantity, note },
    });

    if (quantity !== line.quantity) {
      await assertDiscountsStillCovered(tx, actor, presentOrder(row), {
        lineId,
        isRaised: quantity > line.quantity,
      });
    }

    return recordOrderChange(tx, actor, {
      orderId,
      action: 'order.line.change',
      event: 'bill.item_changed',
      before: { id: lineId, quantity: line.quantity, note: line.note },
      after: { id: lineId, quantity, note },
    });
  });
}

/** Takes off a line that has not gone to the kitchen. Removing it again writes nothing. */
export async function removeOrderLine(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  lineId: string,
): Promise<IOrder> {
  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, actor.branchId);
    const line = await readLine(tx, orderId, lineId);

    if (line.deletedAt) return presentOrder(row);

    assertOrderOpen(row);

    if (line.status !== 'active' || line.sentQuantity > 0) throw lineSent();

    await tx.orderLine.update({
      where: { id: lineId },
      data: { deletedAt: new Date() },
    });
    // The dish's own discount goes with it
    const discounts = row.discounts.filter((each) => each.lineId === lineId);

    await tx.billDiscount.updateMany({
      where: { lineId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await assertDiscountsStillCovered(tx, actor, presentOrder(row), {
      lineId,
      isRaised: false,
    });

    return recordOrderChange(tx, actor, {
      orderId,
      action: 'order.line.remove',
      event: 'bill.item_changed',
      before: { ...line, discounts },
    });
  });
}
