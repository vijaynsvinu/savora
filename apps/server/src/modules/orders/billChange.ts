import type { IOrder, IOrderEvent, IStaffContext } from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import { saveAndEmitEvent } from '../../lib/events';
import type { TTx } from '../../lib/transaction';
import { presentOrder, readOrder, toSharedOrder } from './orderReader';

// What every change to a bill's lines shares.

export async function readBranchOrder(
  tx: TTx,
  orderId: string,
  branchId: string,
) {
  const row = await readOrder(tx, orderId);

  if (!row || row.branchId !== branchId || row.deletedAt) {
    throw new AppError(404, 'request.not_found', 'Bill not found.');
  }

  return row;
}

/** A held bill still takes changes (rule CL-10). */
export function assertOrderOpen(order: { status: string }): void {
  if (order.status === 'billed' || order.status === 'cancelled') {
    throw new AppError(409, 'order.closed', 'This bill is already closed.');
  }
}

interface ILineChange {
  orderId: string;
  action: 'order.line.add' | 'order.line.change' | 'order.line.remove';
  event: 'bill.item_added' | 'bill.item_changed';
  /** The line only: the whole bill would copy the customer's details into every row. */
  before?: unknown;
  after?: unknown;
}

/** Call after the line is written: marks the bill changed, records it and tells the screens. */
export async function recordLineChange(
  tx: TTx,
  actor: IStaffContext,
  change: ILineChange,
): Promise<IOrder> {
  const { branchId, staffId } = actor;
  const { orderId } = change;

  // A child row does not touch the bill's own time
  await tx.order.update({
    where: { id: orderId },
    data: { updatedAt: new Date() },
  });

  const order = presentOrder((await readOrder(tx, orderId))!);
  const person = await tx.staff.findUniqueOrThrow({
    where: { id: staffId },
    select: { name: true },
  });
  const payload: IOrderEvent = {
    order: toSharedOrder(order),
    byName: person.name,
  };

  await writeAuditLog(tx, {
    branchId,
    entity: 'order',
    entityId: orderId,
    action: change.action,
    userId: staffId,
    before: change.before,
    after: change.after,
  });
  await saveAndEmitEvent(tx, {
    branchId,
    type: change.event,
    entity: 'order',
    entityId: orderId,
    payload,
    userId: staffId,
  });

  return order;
}
