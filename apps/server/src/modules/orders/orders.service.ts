import {
  calculateBillTotals,
  DEFAULT_TAX_SETUP,
  deriveTableStatus,
  type IOrder,
  type IOrderEvent,
  type IStaffContext,
  type ITableSeated,
  type TCreateOrderBody,
  type TOrderStatus,
  type TOrderType,
  type TTokenKind,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { getPeriodKey, takeNextNumber } from '../../lib/numbering';
import { idReused } from '../../lib/ownIds';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { findOpenShift } from '../shifts/shifts.service';

const ORDER_INCLUDE = {
  table: { select: { id: true, label: true } },
  createdBy: { select: { id: true, name: true } },
} as const;

async function readOrder(db: TDb | TTx, id: string) {
  return db.order.findUnique({ where: { id }, include: ORDER_INCLUDE });
}

type TOrderRow = NonNullable<Awaited<ReturnType<typeof readOrder>>>;

function toOrder(row: TOrderRow): IOrder {
  return {
    id: row.id,
    // The CHECKs in the migration keep these three to their lists
    orderType: row.orderType as TOrderType,
    status: row.status as TOrderStatus,
    tokenKind: row.tokenKind as TTokenKind | null,
    table: row.table,
    guests: row.guests,
    tokenNo: row.tokenNo,
    customer: row.customerPhone
      ? { name: row.customerName, phone: row.customerPhone }
      : null,
    deliveryAddress: row.deliveryAddress,
    lines: [],
    // No dishes yet (4.1c), so the tax settings cannot change these zeros
    totals: calculateBillTotals({
      lines: [],
      priceMode: DEFAULT_TAX_SETUP.priceMode,
      roundOffMode: DEFAULT_TAX_SETUP.roundOff,
    }),
    unsentCount: 0,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** The bill without the customer's contact and address, for the live events. */
function toSharedOrder(order: IOrder): IOrderEvent['order'] {
  const shared: Partial<IOrder> = { ...order };

  delete shared.customer;
  delete shared.deliveryAddress;

  return shared as IOrderEvent['order'];
}

export async function getOrder(
  db: TDb,
  branchId: string,
  orderId: string,
): Promise<IOrder> {
  const row = await readOrder(db, orderId);

  if (!row || row.branchId !== branchId || row.deletedAt) {
    throw new AppError(404, 'request.not_found', 'Bill not found.');
  }

  return toOrder(row);
}

/** The table a new bill is for, if it exists and has no bill yet. */
async function findFreeTable(tx: TTx, branchId: string, tableId: string) {
  const table = await tx.diningTable.findFirst({
    where: { id: tableId, branchId, deletedAt: null },
    select: { currentOrderId: true },
  });

  if (!table) {
    throw new AppError(404, 'request.not_found', 'Table not found.');
  }

  if (table.currentOrderId) {
    throw new AppError(
      409,
      'table.occupied',
      'This table already has a bill.',
      { orderId: table.currentOrderId },
    );
  }
}

/** Token and parcel bills share one series, which starts again at 1 each day. */
async function takeToken(tx: TTx, branchId: string): Promise<number> {
  return takeNextNumber(tx, {
    branchId,
    series: 'token',
    periodKey: getPeriodKey('day', new Date()),
  });
}

const TOKEN_KIND_BY_TYPE: Partial<Record<TOrderType, TTokenKind>> = {
  token: 'eat_here',
  parcel: 'parcel',
};

async function seatTable(
  tx: TTx,
  actor: IStaffContext,
  order: IOrder & { table: { id: string } },
): Promise<void> {
  const { branchId, staffId } = actor;
  const tableId = order.table.id;
  const status = deriveTableStatus({
    hasOrder: true,
    hasSentKot: false,
    hasReadyKot: false,
    hasLateKot: false,
    preBillPrinted: false,
  });
  const seated: ITableSeated = {
    tableId,
    orderId: order.id,
    guests: order.guests,
    captainName: order.createdBy.name,
  };
  const event = {
    branchId,
    entity: 'table',
    entityId: tableId,
    userId: staffId,
  };

  await tx.diningTable.update({
    where: { id: tableId },
    data: { currentOrderId: order.id, status },
  });
  await saveAndEmitEvent(tx, {
    ...event,
    type: 'table.seated',
    payload: seated,
  });
  await saveAndEmitEvent(tx, {
    ...event,
    type: 'table.status',
    payload: { tableId, status, orderId: order.id },
  });
}

/** Opens a bill. The same id sent again answers the saved bill and writes nothing. */
export async function createOrder(
  db: TDb,
  actor: IStaffContext,
  body: TCreateOrderBody,
): Promise<{ order: IOrder; isNew: boolean }> {
  const { branchId, staffId } = actor;

  return runInTransaction(db, async (tx) => {
    // Before the shift and table checks, which a resend of a saved bill would fail
    const known = await readOrder(tx, body.id);

    if (known) {
      if (known.branchId !== branchId) throw idReused();

      return { order: toOrder(known), isNew: false };
    }

    const shift = await findOpenShift(tx, branchId);

    if (!shift) {
      throw new AppError(409, 'shift.not_open', 'No shift is open.');
    }

    if (body.orderType === 'table') {
      await findFreeTable(tx, branchId, body.tableId);
    }

    const tokenKind = TOKEN_KIND_BY_TYPE[body.orderType] ?? null;
    const row = await tx.order.create({
      data: {
        ...body,
        branchId,
        createdById: staffId,
        shiftId: shift.id,
        tokenKind,
        tokenNo: tokenKind ? await takeToken(tx, branchId) : null,
      },
      include: ORDER_INCLUDE,
    });
    const order = toOrder(row);
    const payload: IOrderEvent = {
      order: toSharedOrder(order),
      byName: order.createdBy.name,
    };

    await writeAuditLog(tx, {
      branchId,
      entity: 'order',
      entityId: order.id,
      action: 'order.create',
      userId: staffId,
      after: order,
    });
    await saveAndEmitEvent(tx, {
      branchId,
      type: 'bill.created',
      entity: 'order',
      entityId: order.id,
      payload,
      userId: staffId,
    });

    if (order.table) {
      await seatTable(tx, actor, { ...order, table: order.table });
    }

    return { order, isNew: true };
  });
}
