import {
  calculatePointsEarned,
  type IBillTotals,
  type ICustomerPointsRow,
  type IOrder,
  type IStaffContext,
  type TCustomerPointsReason,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import { runInTransaction, type TTx } from '../../lib/transaction';
import {
  assertOrderOpen,
  readBranchOrder,
  recordOrderChange,
} from '../orders/billChange';
import { presentOrder } from '../orders/orderReader';
import { readCustomerPoints } from '../settings/settings.service';

const LISTED_ROWS = 50;

function tooFew(balance: number, minPointsToUse: number): AppError {
  return new AppError(
    409,
    'points.too_few',
    'There are not enough points to use.',
    { balance, minPointsToUse },
  );
}

/**
 * Takes the customer's points off the bill: all of them, or as many as the bill needs. The balance
 * and point value are kept on the bill, so it works out the same until points are used again.
 */
export async function usePoints(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
): Promise<IOrder> {
  const { branchId } = actor;

  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, branchId);

    assertOrderOpen(row);

    if (!row.customerId) {
      throw new AppError(
        409,
        'order.no_customer',
        'Add the customer to this bill first.',
      );
    }

    const rule = await readCustomerPoints(tx, branchId);

    if (!rule.enabled) {
      throw new AppError(409, 'points.off', 'Customer points are turned off.');
    }

    const { pointsBalance } = await tx.customer.findUniqueOrThrow({
      where: { id: row.customerId },
      select: { pointsBalance: true },
    });
    const use = {
      pointsAvailable: pointsBalance,
      pointValuePaise: rule.pointValuePaise,
    };
    const minimum = Math.max(1, rule.minPointsToUse);

    if (pointsBalance < minimum) {
      throw tooFew(pointsBalance, rule.minPointsToUse);
    }

    const usable = presentOrder({ ...row, ...use }).totals.pointsUsed;

    if (usable < minimum) {
      throw new AppError(
        409,
        'points.bill_too_small',
        'This bill is too small to use points.',
      );
    }

    if (
      row.pointsAvailable === use.pointsAvailable &&
      row.pointValuePaise === use.pointValuePaise
    ) {
      return presentOrder(row);
    }

    await tx.order.update({ where: { id: orderId }, data: use });

    return recordOrderChange(tx, actor, {
      orderId,
      action: 'order.points.use',
      event: 'bill.updated',
      after: { points: usable },
    });
  });
}

export async function removePoints(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
): Promise<IOrder> {
  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, actor.branchId);

    assertOrderOpen(row);

    if (!row.pointsAvailable) return presentOrder(row);

    await tx.order.update({
      where: { id: orderId },
      data: { pointsAvailable: null, pointValuePaise: null },
    });

    return recordOrderChange(tx, actor, {
      orderId,
      action: 'order.points.remove',
      event: 'bill.updated',
    });
  });
}

/**
 * Points spent on one bill must not stay taken off the customer's other running bills: each is
 * brought down to what is left, or has its points removed, and its screens are told.
 */
async function updateOtherBills(
  tx: TTx,
  actor: IStaffContext,
  customerId: string,
  balance: number,
  minPointsToUse: number,
): Promise<void> {
  const orders = await tx.order.findMany({
    where: {
      customerId,
      status: { in: ['open', 'held'] },
      pointsAvailable: { gt: balance },
      deletedAt: null,
    },
    select: { id: true, branchId: true },
  });
  const isEnough = balance >= Math.max(1, minPointsToUse);

  for (const { id, branchId } of orders) {
    await tx.order.update({
      where: { id },
      data: isEnough
        ? { pointsAvailable: balance }
        : { pointsAvailable: null, pointValuePaise: null },
    });
    // The customer is shared, so the bill may be another branch's
    await recordOrderChange(
      tx,
      { ...actor, branchId },
      {
        orderId: id,
        action: isEnough ? 'order.points.use' : 'order.points.remove',
        event: 'bill.updated',
      },
    );
  }
}

/**
 * On payment, in its transaction: one more visit, the points used taken off and the points this
 * bill earns added. The balance is checked as it is taken, so two bills can't spend the same points.
 */
export async function settleCustomer(
  tx: TTx,
  actor: IStaffContext,
  customerId: string,
  bill: { id: string; totals: IBillTotals },
): Promise<void> {
  const { branchId } = actor;
  const rule = await readCustomerPoints(tx, branchId);
  const used = bill.totals.pointsUsed;
  const earned = calculatePointsEarned(rule, bill.totals);
  const { count } = await tx.customer.updateMany({
    // Only a bill that spends points needs them to be there still
    where: { id: customerId, ...(used && { pointsBalance: { gte: used } }) },
    data: {
      pointsBalance: { increment: earned - used },
      visitCount: { increment: 1 },
      lastVisitAt: new Date(),
    },
  });

  if (count === 0) {
    // No balance here: whoever takes payments need not see the customer
    throw new AppError(
      409,
      'points.too_few',
      'There are not enough points to use.',
    );
  }

  const rows: { points: number; reason: TCustomerPointsReason }[] = [
    { points: -used, reason: 'used' },
    { points: earned, reason: 'earned' },
  ];

  for (const row of rows.filter((each) => each.points !== 0)) {
    await tx.customerPoints.create({
      data: { ...row, customerId, billId: bill.id },
    });
  }

  if (used) {
    const { pointsBalance } = await tx.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { pointsBalance: true },
    });

    await updateOtherBills(
      tx,
      actor,
      customerId,
      pointsBalance,
      rule.minPointsToUse,
    );
  }
}

/** The latest rows. Customers are shared by every branch, so there is no branch filter. */
export async function listPoints(
  db: TDb,
  customerId: string,
): Promise<ICustomerPointsRow[]> {
  const customer = await db.customer.findFirst({
    where: { id: customerId, deletedAt: null },
    select: { id: true },
  });

  if (!customer) {
    throw new AppError(404, 'request.not_found', 'Customer not found.');
  }

  const rows = await db.customerPoints.findMany({
    where: { customerId, deletedAt: null },
    orderBy: { id: 'desc' },
    take: LISTED_ROWS,
    select: {
      id: true,
      points: true,
      reason: true,
      createdAt: true,
      billId: true,
    },
  });

  // No relation: a row keeps only its bill's id
  const bills = await db.bill.findMany({
    where: { id: { in: rows.flatMap((row) => row.billId ?? []) } },
    select: { id: true, billNo: true },
  });
  const billNos = new Map(bills.map((bill) => [bill.id, bill.billNo]));

  return rows.map(({ billId, createdAt, reason, ...row }) => ({
    ...row,
    // The CHECK in the migration keeps it to its list
    reason: reason as TCustomerPointsReason,
    billNo: billNos.get(billId ?? '') ?? null,
    createdAt: createdAt.toISOString(),
  }));
}
