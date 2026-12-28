import {
  orderLifecycle,
  type IOrder,
  type IOrderSummary,
  type IStaffContext,
  type TOpenOrderStatus,
  type TOrderStatus,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import { runInTransaction } from '../../lib/transaction';
import {
  assertOrderOpen,
  readBranchOrder,
  recordOrderChange,
} from './billChange';
import { ORDER_INCLUDE, presentOrder } from './orderReader';

// The open bills strip, and parking a bill on it.

function toSummary(order: IOrder): IOrderSummary {
  const active = order.lines.filter((line) => line.status === 'active');

  return {
    id: order.id,
    orderType: order.orderType,
    // The query asks for these two only
    status: order.status as TOpenOrderStatus,
    table: order.table,
    tokenNo: order.tokenNo,
    tokenKind: order.tokenKind,
    customerName:
      order.orderType === 'delivery' ? (order.customer?.name ?? null) : null,
    totalPaise: order.totals.totalPaise,
    itemCount: active.reduce((sum, line) => sum + line.quantity, 0),
    unsentCount: order.unsentCount,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

/** The branch's running bills, newest first, whatever shift they started in. */
export async function listOpenOrders(
  db: TDb,
  branchId: string,
  statuses: TOpenOrderStatus[],
): Promise<IOrderSummary[]> {
  const rows = await db.order.findMany({
    where: { branchId, status: { in: statuses }, deletedAt: null },
    // The device makes the ids, so only the time gives the order
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: ORDER_INCLUDE,
  });

  return rows.map((row) => toSummary(presentOrder(row)));
}

interface IMove {
  to: TOpenOrderStatus;
  action: 'order.hold' | 'order.resume';
  refusal: AppError;
}

async function moveOrder(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  move: IMove,
): Promise<IOrder> {
  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, actor.branchId);

    assertOrderOpen(row);

    const from = row.status as TOrderStatus;

    if (!orderLifecycle.canMove(from, move.to)) throw move.refusal;

    await tx.order.update({
      where: { id: orderId },
      data: { status: move.to },
    });

    return recordOrderChange(tx, actor, {
      orderId,
      action: move.action,
      event: 'bill.updated',
      before: { status: from },
      after: { status: move.to },
    });
  });
}

/** Parks a bill. It stays in the strip and still takes dishes (rule CL-10). */
export async function holdOrder(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
): Promise<IOrder> {
  return moveOrder(db, actor, orderId, {
    to: 'held',
    action: 'order.hold',
    refusal: new AppError(
      409,
      'order.not_open',
      'This bill is already on hold.',
    ),
  });
}

export async function resumeOrder(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
): Promise<IOrder> {
  return moveOrder(db, actor, orderId, {
    to: 'open',
    action: 'order.resume',
    refusal: new AppError(409, 'order.not_held', 'This bill is not on hold.'),
  });
}
