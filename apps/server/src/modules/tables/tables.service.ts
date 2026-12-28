import {
  tableShapeSchema,
  tableStatusSchema,
  type IFloorPlanView,
  type IOrder,
  type IStaffContext,
  type ITableMoved,
  type ITableStatusChange,
  type ITableView,
  type TMoveOrderBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { assertOrderOpen, readBranchOrder } from '../orders/billChange';
import { ORDER_INCLUDE, presentOrder, readOrder } from '../orders/orderReader';

function countTables(tables: ITableView[]): IFloorPlanView['counts'] {
  const counts = {
    free: 0,
    busy: 0,
    wantsBill: 0,
    late: 0,
    seatsUsed: 0,
    seats: 0,
  };

  for (const table of tables) {
    if (table.status === 'free') counts.free += 1;
    else if (table.status === 'wants_bill') counts.wantsBill += 1;
    else if (table.status === 'late') counts.late += 1;
    else counts.busy += 1;

    counts.seats += table.seats;
    counts.seatsUsed += table.order?.guests ?? 0;
  }

  return counts;
}

/** Every table by area, with the bill of each one taken. */
export async function listTables(
  db: TDb,
  branchId: string,
): Promise<IFloorPlanView> {
  const where = { branchId, deletedAt: null };
  const areas = await db.diningArea.findMany({
    where,
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true, sortOrder: true },
  });
  const rows = await db.diningTable.findMany({
    where,
    orderBy: { id: 'asc' },
  });
  const orderIds = rows.flatMap((row) => row.currentOrderId ?? []);
  const orderRows = await db.order.findMany({
    where: { id: { in: orderIds }, branchId, deletedAt: null },
    include: ORDER_INCLUDE,
  });
  const orders = new Map(
    orderRows.map((row) => [row.id, presentOrder(row)] as const),
  );
  const tables = rows.map((row): ITableView => {
    const order = orders.get(row.currentOrderId ?? '');

    return {
      id: row.id,
      areaId: row.areaId,
      label: row.label,
      seats: row.seats,
      // The CHECKs in the migration keep these two to their lists
      shape: tableShapeSchema.parse(row.shape),
      status: tableStatusSchema.parse(row.status),
      x: row.x,
      y: row.y,
      width: row.width,
      height: row.height,
      order: order
        ? {
            id: order.id,
            guests: order.guests,
            totalPaise: order.totals.totalPaise,
            captainName: order.createdBy.name,
            openedAt: order.createdAt,
          }
        : null,
    };
  });

  return {
    areas: areas.map((area) => ({
      ...area,
      tables: tables.filter((table) => table.areaId === area.id),
    })),
    counts: countTables(tables),
  };
}

/**
 * Gives the free table the party's bill and colour. It takes the table only while it is still
 * free, so of two parties moving to it at once, one is refused.
 */
async function claimTable(
  tx: TTx,
  branchId: string,
  tableId: string,
  data: { currentOrderId: string; status: string },
): Promise<void> {
  const where = { id: tableId, branchId, deletedAt: null };
  const claimed = await tx.diningTable.updateMany({
    where: { ...where, status: 'free', currentOrderId: null },
    data,
  });

  if (claimed.count === 1) return;

  const table = await tx.diningTable.findFirst({
    where,
    select: { currentOrderId: true },
  });

  if (!table) {
    throw new AppError(404, 'request.not_found', 'Table not found.');
  }

  throw new AppError(409, 'table.occupied', 'This table already has a bill.', {
    orderId: table.currentOrderId,
  });
}

/** Moves a party: its bill goes to a free table and the old table is free again. */
export async function moveOrder(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  { toTableId }: TMoveOrderBody,
): Promise<IOrder> {
  const { branchId, staffId } = actor;

  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, branchId);

    assertOrderOpen(row);

    const fromTableId = row.tableId;

    if (!fromTableId) {
      throw new AppError(409, 'order.no_table', 'This bill is not at a table.');
    }

    // Sending the same move again, after a lost answer, changes nothing
    if (fromTableId === toTableId) return presentOrder(row);

    const from = await tx.diningTable.findUniqueOrThrow({
      where: { id: fromTableId },
      select: { status: true },
    });
    // The colour goes with the party: it comes from the bill, not from the table
    const status = tableStatusSchema.parse(from.status);

    await claimTable(tx, branchId, toTableId, {
      currentOrderId: orderId,
      status,
    });
    await tx.diningTable.updateMany({
      where: { id: fromTableId, currentOrderId: orderId },
      data: { currentOrderId: null, status: 'free' },
    });
    await tx.order.update({
      where: { id: orderId },
      data: { tableId: toTableId },
    });
    await writeAuditLog(tx, {
      branchId,
      entity: 'order',
      entityId: orderId,
      action: 'order.move',
      userId: staffId,
      before: { tableId: fromTableId },
      after: { tableId: toTableId },
    });

    const moved: ITableMoved = { fromTableId, toTableId, orderId };
    const changes: ITableStatusChange[] = [
      { tableId: fromTableId, status: 'free', orderId: null },
      { tableId: toTableId, status, orderId },
    ];
    const event = { branchId, entity: 'table', userId: staffId };

    await saveAndEmitEvent(tx, {
      ...event,
      type: 'table.moved',
      entityId: toTableId,
      payload: moved,
    });

    for (const change of changes) {
      await saveAndEmitEvent(tx, {
        ...event,
        type: 'table.status',
        entityId: change.tableId,
        payload: change,
      });
    }

    return presentOrder((await readOrder(tx, orderId))!);
  });
}
