import type {
  IOrder,
  IStaffContext,
  TAddDiscountBody,
  TDiscountLimit,
  TRemoveDiscountBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import { idReused } from '../../lib/ownIds';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { verifyStaffPin } from '../auth/auth.service';
import {
  assertOrderOpen,
  readBranchOrder,
  recordOrderChange,
} from '../orders/billChange';
import { presentOrder, readOrder } from '../orders/orderReader';
import { isBillWithinLimit, readLimitsOf } from './discountLimits';

const PERMISSION = 'bill.discount';

/** The bill if this id was used on it already, which makes this a resend. */
async function findResend(
  db: TDb | TTx,
  orderId: string,
  discountId: string,
): Promise<boolean> {
  const known = await db.billDiscount.findUnique({
    where: { id: discountId },
    select: { orderId: true },
  });

  if (known && known.orderId !== orderId) throw idReused();

  return known !== null;
}

/**
 * The bill as it would be with this discount, which replaces the one in its place. Throws if it
 * can't have it at all.
 */
async function tryDiscount(
  tx: TTx,
  actor: IStaffContext,
  orderId: string,
  body: TAddDiscountBody,
): Promise<{ order: IOrder; replacedId: string | null }> {
  const row = await readBranchOrder(tx, orderId, actor.branchId);

  assertOrderOpen(row);

  const current = presentOrder(row);
  const lineId = body.lineId ?? null;
  const line = current.lines.find((each) => each.id === lineId);

  if (lineId && line?.status !== 'active') {
    throw new AppError(
      404,
      'request.not_found',
      'Dish not found on this bill.',
    );
  }

  const replaced = current.discounts.find((each) => each.lineId === lineId);
  const without = {
    ...row,
    discounts: row.discounts.filter((each) => each.id !== replaced?.id),
  };
  const before = presentOrder(without);
  // What this discount comes off: the dish, or the bill after the dishes' own discounts
  const basePaise = line
    ? before.totals.subtotalPaise -
      presentOrder({
        ...without,
        lines: without.lines.filter((each) => each.id !== line.id),
        discounts: [],
      }).totals.subtotalPaise
    : before.totals.subtotalPaise -
      before.discounts
        .filter((each) => each.lineId !== null)
        .reduce((sum, each) => sum + each.amountPaise, 0);

  // Or it would take effect later, on dishes nobody had added when it was checked
  if (body.type === 'flat' && body.value > basePaise) {
    throw new AppError(
      400,
      'discount.too_large',
      'The discount is more than the amount it comes off.',
    );
  }

  const person = { id: actor.staffId, name: '' };
  const order = presentOrder({
    ...without,
    discounts: [
      ...without.discounts,
      {
        id: body.id,
        lineId,
        type: body.type,
        value: body.value,
        reason: body.reason,
        givenBy: person,
        approvedBy: null,
      },
    ],
  });

  return { order, replacedId: replaced?.id ?? null };
}

/** Who needs no one's help: they may give discounts, and their limit covers the whole bill's. */
async function canGiveAlone(
  tx: TTx,
  actor: IStaffContext,
  order: IOrder,
): Promise<{ covered: boolean; limit: TDiscountLimit | undefined }> {
  const [limit] = await readLimitsOf(tx, actor.branchId, [actor.staffId]);
  const covered =
    actor.permissions.includes(PERMISSION) && isBillWithinLimit(limit, order);

  return { covered, limit };
}

function needsApproval(limit: TDiscountLimit | undefined): AppError {
  return new AppError(403, 'discount.needs_approval', 'This needs a manager.', {
    limit: limit ?? null,
  });
}

/** The manager whose PIN was typed on the person's own device. Never inside a transaction. */
async function verifyApprover(
  db: TDb,
  actor: IStaffContext,
  body: TRemoveDiscountBody,
): Promise<string | null> {
  const { approverStaffId, approverPin } = body;

  // The owner's password sign-in from the internet has no device to count wrong PINs on
  if (!approverStaffId || !approverPin || !actor.deviceId) return null;

  const approver = await verifyStaffPin(
    db,
    { id: actor.deviceId, branchId: actor.branchId },
    { staffId: approverStaffId, pin: approverPin },
  );
  const mayDiscount = approver.role.permissions.some(
    (row) => row.permission === PERMISSION,
  );

  if (!mayDiscount) {
    throw new AppError(
      403,
      'auth.forbidden',
      'You are not allowed to do this.',
    );
  }

  return approver.id;
}

export async function addDiscount(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  body: TAddDiscountBody,
): Promise<{ order: IOrder; isNew: boolean }> {
  const resent = async (tx: TDb | TTx) => ({
    order: presentOrder(await readBranchOrder(tx, orderId, actor.branchId)),
    isNew: false,
  });
  // The first look, before any PIN is checked: a resend or a bill that can't have it asks no one
  const first = await runInTransaction(db, async (tx) => {
    await readBranchOrder(tx, orderId, actor.branchId);

    if (await findResend(tx, orderId, body.id))
      return { resend: true as const };

    const { order } = await tryDiscount(tx, actor, orderId, body);

    const alone = await canGiveAlone(tx, actor, order);

    return { resend: false as const, ...alone };
  });

  if (first.resend) return resent(db);

  const approvedById = first.covered
    ? null
    : await verifyApprover(db, actor, body);

  if (!first.covered && !approvedById) throw needsApproval(first.limit);

  // Checked again: the bill or a limit may have changed while the PIN was checked
  return runInTransaction(db, async (tx) => {
    if (await findResend(tx, orderId, body.id)) return resent(tx);

    const { order, replacedId } = await tryDiscount(tx, actor, orderId, body);

    if (approvedById) {
      const [limit] = await readLimitsOf(tx, actor.branchId, [approvedById]);

      if (!isBillWithinLimit(limit, order)) {
        throw new AppError(
          403,
          'discount.over_limit',
          'This is more than they can give.',
        );
      }
    } else {
      const { covered, limit } = await canGiveAlone(tx, actor, order);

      if (!covered) throw needsApproval(limit);
    }

    if (replacedId) {
      await tx.billDiscount.update({
        where: { id: replacedId },
        data: { deletedAt: new Date() },
      });
    }

    const { id, type, value, reason } = body;
    const lineId = body.lineId ?? null;

    await tx.billDiscount.create({
      data: {
        id,
        orderId,
        lineId,
        type,
        value,
        reason,
        givenById: actor.staffId,
        approvedById,
      },
    });

    const saved = await recordOrderChange(tx, actor, {
      orderId,
      action: 'order.discount.add',
      event: 'bill.updated',
      before: replacedId
        ? order.discounts.find((each) => each.id === replacedId)
        : undefined,
      after: { id, lineId, type, value, reason, approvedById },
    });

    return { order: saved, isNew: true };
  });
}

/** Removing one already removed changes nothing. */
export async function removeDiscount(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  discountId: string,
  body: TRemoveDiscountBody,
): Promise<IOrder> {
  const find = async (tx: TDb | TTx) => {
    const row = await readBranchOrder(tx, orderId, actor.branchId);
    const discount = await tx.billDiscount.findUnique({
      where: { id: discountId },
    });

    if (!discount || discount.orderId !== orderId) {
      throw new AppError(404, 'request.not_found', 'Discount not found.');
    }

    return { row, discount };
  };
  const { discount } = await find(db);
  const isOwn =
    discount.givenById === actor.staffId ||
    actor.permissions.includes(PERMISSION);
  const approvedById =
    isOwn || discount.deletedAt ? null : await verifyApprover(db, actor, body);

  if (!isOwn && !discount.deletedAt && !approvedById) {
    throw needsApproval(undefined);
  }

  return runInTransaction(db, async (tx) => {
    const { row, discount: current } = await find(tx);

    if (current.deletedAt) return presentOrder(row);

    assertOrderOpen(row);

    await tx.billDiscount.update({
      where: { id: discountId },
      data: { deletedAt: new Date() },
    });

    const { lineId, type, value, reason } = current;

    return recordOrderChange(tx, actor, {
      orderId,
      action: 'order.discount.remove',
      event: 'bill.updated',
      before: { id: discountId, lineId, type, value, reason },
      after: { approvedById },
    });
  });
}

/**
 * After dishes are taken off or lowered: refuses the change if the discounts left are now more
 * than anyone who gave or approved one may give.
 */
export async function assertDiscountsStillCovered(
  tx: TTx,
  branchId: string,
  orderId: string,
): Promise<void> {
  const order = presentOrder((await readOrder(tx, orderId))!);
  const people = order.discounts.map(
    (each) => (each.approvedBy ?? each.givenBy).id,
  );
  const limits = await readLimitsOf(tx, branchId, people);

  if (
    order.discounts.length > 0 &&
    !limits.some((limit) => isBillWithinLimit(limit, order))
  ) {
    throw new AppError(
      409,
      'discount.remove_first',
      'The discount would be too large. Remove it first.',
    );
  }
}
