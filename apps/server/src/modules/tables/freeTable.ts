import type { IStaffContext, ITableStatusChange } from '@savora/shared';

import { saveAndEmitEvent } from '../../lib/events';
import type { TTx } from '../../lib/transaction';

/** Frees the table this order sits at, if any, and answers its id. */
export async function freeTable(
  tx: TTx,
  actor: IStaffContext,
  orderId: string,
): Promise<string | null> {
  const { branchId, staffId } = actor;
  const table = await tx.diningTable.findFirst({
    where: { branchId, currentOrderId: orderId },
    select: { id: true },
  });

  if (!table) return null;

  const change: ITableStatusChange = {
    tableId: table.id,
    status: 'free',
    orderId: null,
  };

  await tx.diningTable.update({
    where: { id: table.id },
    data: { currentOrderId: null, status: 'free' },
  });
  await saveAndEmitEvent(tx, {
    branchId,
    type: 'table.status',
    entity: 'table',
    entityId: table.id,
    payload: change,
    userId: staffId,
  });

  return table.id;
}
