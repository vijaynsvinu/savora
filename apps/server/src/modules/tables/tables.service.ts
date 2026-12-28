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
  type TSeatTableBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import { runOnce } from '../../lib/clientRequests';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { idReused } from '../../lib/ownIds';
import type { TTx } from '../../lib/transaction';
import { assertOrderOpen, readBranchOrder } from '../orders/billChange';
import { ORDER_INCLUDE, presentOrder } from '../orders/orderReader';
import { createOrder, getOrder } from '../orders/orders.service';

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
  /** Guests' names are for customer.manage. */
  showGuests: boolean,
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
            guestName: showGuests ? (order.customer?.name ?? null) : null,
            captainName: order.createdBy.name,
            openedAt: order.createdAt,
          }
        : null,
    };
  });

  const plan = areas.map((area) => ({
    ...area,
    tables: tables.filter((table) => table.areaId === area.id),
  }));

  return {
    areas: plan,
    // Only what is shown: a layout saved between the reads can't skew them
    counts: countTables(plan.flatMap((area) => area.tables)),
  };
}

/**
 * Opens the table's bill for a party. The table is not compared on a resend, since the party may
 * have moved since; a saved bill of another kind means the id was used before.
 */
export async function seatParty(
  db: TDb,
  actor: IStaffContext,
  tableId: string,
  { orderId, guests }: TSeatTableBody,
): Promise<{ order: IOrder; isNew: boolean }> {
  const result = await createOrder(db, actor, {
    id: orderId,
    orderType: 'table',
    tableId,
    guests,
  });

  if (result.order.orderType !== 'table') throw idReused();

  return result;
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
): Promise<string> {
  const where = { id: tableId, branchId, deletedAt: null };
  const claimed = await tx.diningTable.updateMany({
    where: { ...where, status: 'free', currentOrderId: null },
    data,
  });

  const table = await tx.diningTable.findFirst({
    where,
    select: { label: true, currentOrderId: true },
  });

  if (!table) {
    throw new AppError(404, 'request.not_found', 'Table not found.');
  }

  if (claimed.count === 1) return table.label;

  throw new AppError(409, 'table.occupied', 'This table already has a bill.', {
    orderId: table.currentOrderId,
  });
}

async function moveParty(
  tx: TTx,
  actor: IStaffContext,
  orderId: string,
  { fromTableId, toTableId }: Omit<TMoveOrderBody, 'requestId'>,
): Promise<void> {
  const { branchId, staffId } = actor;
  const row = await readBranchOrder(tx, orderId, branchId);

  assertOrderOpen(row);

  if (!row.tableId) {
    throw new AppError(409, 'order.no_table', 'This bill is not at a table.');
  }

  // Someone else has made this move already
  if (row.tableId === toTableId) return;

  if (row.tableId !== fromTableId) {
    throw new AppError(
      409,
      'order.moved',
      'This party has already moved to another table.',
      { tableId: row.tableId },
    );
  }

  const from = await tx.diningTable.findUniqueOrThrow({
    where: { id: fromTableId },
    select: { status: true },
  });
  // The colour goes with the party: it comes from the bill, not from the table
  const status = tableStatusSchema.parse(from.status);

  const toTableLabel = await claimTable(tx, branchId, toTableId, {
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

  const moved: ITableMoved = {
    fromTableId,
    toTableId,
    toTableLabel,
    orderId,
  };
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
}

/**
 * Moves a party: its bill goes to a free table and the old table is free again. A request id
 * already used moves nothing, even if the party has since come back to the table it left.
 */
export async function moveOrder(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  { requestId, ...move }: TMoveOrderBody,
): Promise<IOrder> {
  const { branchId } = actor;

  await runOnce(
    db,
    {
      id: requestId,
      branchId,
      kind: 'order.move',
      body: { orderId, ...move },
    },
    async (tx) => {
      await moveParty(tx, actor, orderId, move);

      // The answer is read afresh, so no copy of the bill is kept
      return null;
    },
  );

  return getOrder(db, branchId, orderId);
}
