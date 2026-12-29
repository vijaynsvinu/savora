import {
  getUncappedPercentBp,
  isDiscountWithinLimit,
  type IOrder,
  type IOrderDiscount,
  type IStaffContext,
  type TAddDiscountBody,
  type TDiscountLimit,
  type TRemoveDiscountBody,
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
import { readDiscountLimits } from '../settings/settings.service';
import { readLimitsOf } from './discountLimits';

const PERMISSION = 'bill.discount';

function isCovered(limit: TDiscountLimit | undefined, order: IOrder): boolean {
  return isDiscountWithinLimit(limit, {
    ...order.totals,
    discounts: order.discounts,
  });
}

/**
 * A flat amount above what it comes off would take effect later, on dishes nobody had added when
 * it was checked.
 */
function hasFlatWaiting(order: IOrder): boolean {
  return order.discounts.some(
    (each) => each.type === 'flat' && each.amountPaise < each.value,
  );
}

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
): Promise<{
  order: IOrder;
  replaced: IOrderDiscount | undefined;
  capPaise: number | null;
}> {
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
        capPaise: null,
        reason: body.reason,
        givenBy: person,
        approvedBy: null,
      },
    ],
  });

  if (hasFlatWaiting(order)) throw tooLarge();

  // A percent that is large, alone or with the others, is for the dishes there now: what is
  // added later needs a new approval
  const limits = await readDiscountLimits(tx, actor.branchId);
  const uncappedBp = getUncappedPercentBp(limits);
  const isCapped =
    body.type === 'percent' &&
    (body.value > uncappedBp ||
      !isCovered({ maxPercentBp: uncappedBp, maxFlatPaise: null }, order));

  if (!isCapped) return { order, replaced, capPaise: null };

  const { amountPaise } = order.discounts.find((each) => each.id === body.id)!;

  // It would stay at nothing
  if (amountPaise === 0) {
    throw new AppError(
      400,
      'discount.too_large',
      'There is nothing left on the bill to discount.',
    );
  }

  return { order, replaced, capPaise: amountPaise };
}

/** Who needs no one's help: they may give discounts, and their limit covers the whole bill's. */
async function canGiveAlone(
  tx: TTx,
  actor: IStaffContext,
  order: IOrder,
): Promise<{ covered: boolean; limit: TDiscountLimit | undefined }> {
  const [limit] = await readLimitsOf(tx, actor.branchId, [actor.staffId]);
  const covered =
    actor.permissions.includes(PERMISSION) && isCovered(limit, order);

  return { covered, limit };
}

function tooLarge(): AppError {
  return new AppError(
    400,
    'discount.too_large',
    'The discount is more than the amount it comes off.',
  );
}

function removeFirst(): AppError {
  return new AppError(
    409,
    'discount.remove_first',
    'The discount would be too large. Remove it first.',
  );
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

    const { order, capPaise } = await tryDiscount(tx, actor, orderId, body);

    const alone = await canGiveAlone(tx, actor, order);

    return { resend: false as const, capPaise, ...alone };
  });

  if (first.resend) return resent(db);

  const approvedById = first.covered
    ? null
    : await verifyApprover(db, actor, body);

  if (!first.covered && !approvedById) throw needsApproval(first.limit);

  // Checked again: the bill or a limit may have changed while the PIN was checked
  return runInTransaction(db, async (tx) => {
    if (await findResend(tx, orderId, body.id)) return resent(tx);

    const tried = await tryDiscount(tx, actor, orderId, body);
    const { order, replaced } = tried;
    // Dishes added while the PIN was checked must not raise the cap
    const caps = [first.capPaise, tried.capPaise].filter((cap) => cap !== null);
    const capPaise = caps.length ? Math.min(...caps) : null;

    if (approvedById) {
      const [limit] = await readLimitsOf(tx, actor.branchId, [approvedById]);

      if (!isCovered(limit, order)) {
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

    if (replaced) {
      await tx.billDiscount.update({
        where: { id: replaced.id },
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
        capPaise,
        reason,
        givenById: actor.staffId,
        approvedById,
      },
    });

    const saved = await recordOrderChange(tx, actor, {
      orderId,
      action: 'order.discount.add',
      event: 'bill.updated',
      before: replaced,
      after: { id, lineId, type, value, capPaise, reason, approvedById },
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
  const { row: first, discount } = await find(db);

  // Before anyone is asked for a PIN
  if (!discount.deletedAt) assertOrderOpen(first);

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

    const { lineId, type, value, capPaise, reason } = current;

    return recordOrderChange(tx, actor, {
      orderId,
      action: 'order.discount.remove',
      event: 'bill.updated',
      before: { id: discountId, lineId, type, value, capPaise, reason },
      after: { approvedById },
    });
  });
}

/**
 * The bill without its capped discounts. Each was approved in percent and rupees and can pass
 * neither, so a dish change need not compare them. Together they are checked by
 * `isPastApprover`.
 */
function withoutCapped(order: IOrder): IOrder {
  const discounts = order.discounts.filter((each) => each.capPaise === null);
  const discountPaise = discounts.reduce(
    (sum, each) => sum + each.amountPaise,
    0,
  );

  return { ...order, discounts, totals: { ...order.totals, discountPaise } };
}

/**
 * True when capped discounts, though each within what was approved, now take a bigger share of
 * the bill together than any of their approvers may give.
 */
async function isPastApprover(
  tx: TTx,
  branchId: string,
  order: IOrder,
): Promise<boolean> {
  const people = order.discounts
    .filter((each) => each.capPaise !== null)
    .map((each) => (each.approvedBy ?? each.givenBy).id);

  if (people.length === 0) return false;

  const limits = await readLimitsOf(tx, branchId, people);
  const percentBp = Math.max(
    0,
    ...limits.map((limit) => limit?.maxPercentBp ?? 0),
  );
  const { subtotalPaise, discountPaise } = order.totals;

  return (
    discountPaise >
    Math.round((subtotalPaise * percentBp) / 10_000) + order.discounts.length
  );
}

/**
 * After a quantity changes or dishes are taken off. Refuses the change if a flat amount would be
 * left waiting for later dishes, or if the discounts become a bigger share of the bill than the
 * person making the change may give. Someone else's approval does not count: they approved the
 * bill as it was.
 *
 * When a line is lowered or removed, the other discounts are compared on their own too, so that
 * a dish with a big approved discount can't hide them and then be taken off. More of a
 * discounted dish may still reach that dish's own percent, which was already checked.
 */
export async function assertDiscountsStillCovered(
  tx: TTx,
  actor: IStaffContext,
  beforeChange: IOrder,
  change: { lineId: string; isRaised: boolean },
): Promise<void> {
  const changed = presentOrder((await readOrder(tx, beforeChange.id))!);

  if (hasFlatWaiting(changed)) throw removeFirst();

  const isWholeBigger =
    changed.totals.discountPaise * beforeChange.totals.subtotalPaise >
    (beforeChange.totals.discountPaise + changed.discounts.length) *
      changed.totals.subtotalPaise;

  if (isWholeBigger && (await isPastApprover(tx, actor.branchId, changed))) {
    const { covered } = await canGiveAlone(tx, actor, changed);

    if (!covered) throw removeFirst();
  }

  const before = withoutCapped(beforeChange);
  const after = withoutCapped(changed);

  const rounding = after.discounts.length;
  const grew = (beforePaise: number, afterPaise: number) =>
    afterPaise * before.totals.subtotalPaise >
    (beforePaise + rounding) * after.totals.subtotalPaise;
  const others = (order: IOrder) =>
    order.discounts
      .filter((each) => each.lineId !== change.lineId)
      .reduce((sum, each) => sum + each.amountPaise, 0);
  const isBigger =
    grew(before.totals.discountPaise, after.totals.discountPaise) ||
    (!change.isRaised && grew(others(before), others(after)));

  if (!isBigger) return;

  const raisedLineId = change.isRaised ? change.lineId : undefined;
  const own = after.discounts.find(
    (each) => each.lineId === raisedLineId && each.type === 'percent',
  );
  const isWithinOwnPercent =
    own !== undefined &&
    after.totals.discountPaise <=
      Math.round((after.totals.subtotalPaise * own.value) / 10_000) + rounding;

  if (isWithinOwnPercent) return;

  const { covered } = await canGiveAlone(tx, actor, after);

  if (!covered) throw removeFirst();
}
