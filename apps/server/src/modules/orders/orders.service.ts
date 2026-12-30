import {
  deriveTableStatus,
  isOrderTypeOffered,
  type IOrder,
  type IOrderEvent,
  type IStaffContext,
  type ITableSeated,
  type TCreateOrderBody,
  type TServiceStyle,
  type TOrderType,
  type TTokenKind,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { raiseNumber, takeNextNumber } from '../../lib/numbering';
import { idReused } from '../../lib/ownIds';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { findOrCreateCustomer } from '../customers/customers.service';
import { getTokenSeries } from '../settings/serviceStyle';
import { readServiceStyle, readTaxSetup } from '../settings/settings.service';
import { findOpenShift } from '../shifts/shifts.service';
import { presentOrder, readOrder, toSharedOrder } from './orderReader';

export async function getOrder(
  db: TDb,
  branchId: string,
  orderId: string,
): Promise<IOrder> {
  const row = await readOrder(db, orderId);

  if (!row || row.branchId !== branchId || row.deletedAt) {
    throw new AppError(404, 'request.not_found', 'Bill not found.');
  }

  return presentOrder(row);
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

/** The next token: one after the last, and never below the first number set. */
export async function takeToken(
  tx: TTx,
  branchId: string,
  tokens: TServiceStyle['tokens'],
): Promise<number> {
  const series = getTokenSeries(branchId, tokens);

  await raiseNumber(tx, series, tokens.firstNumber - 1);

  return takeNextNumber(tx, series);
}

const TOKEN_KIND_BY_TYPE: Partial<Record<TOrderType, TTokenKind>> = {
  token: 'eat_here',
  parcel: 'parcel',
};

export async function seatTable(
  tx: TTx,
  actor: IStaffContext,
  order: IOrder & { table: { id: string } },
  hasSentKot = false,
): Promise<void> {
  const { branchId, staffId } = actor;
  const tableId = order.table.id;
  const status = deriveTableStatus({
    hasOrder: true,
    hasSentKot,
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

      return { order: presentOrder(known), isNew: false };
    }

    // So an out-of-date screen can't open what the shop has turned off
    const service = await readServiceStyle(tx, branchId);

    if (!isOrderTypeOffered(service.style, body.orderType)) {
      throw new AppError(
        409,
        'service_style.not_allowed',
        'The service style does not offer this kind of bill.',
      );
    }

    const shift = await findOpenShift(tx, branchId);

    if (!shift) {
      throw new AppError(409, 'shift.not_open', 'No shift is open.');
    }

    if (body.orderType === 'table') {
      await findFreeTable(tx, branchId, body.tableId);
    }

    const tokenKind = TOKEN_KIND_BY_TYPE[body.orderType] ?? null;
    const tax = await readTaxSetup(tx, branchId);
    // A delivery's phone makes its customer, with no extra permission
    const customer =
      body.orderType === 'delivery'
        ? await findOrCreateCustomer(tx, body.customerPhone, body.customerName)
        : null;

    await tx.order.create({
      data: {
        ...tax,
        ...body,
        customerId: customer?.id,
        branchId,
        createdById: staffId,
        shiftId: shift.id,
        tokenKind,
        tokenNo: tokenKind
          ? await takeToken(tx, branchId, service.tokens)
          : null,
      },
    });
    const order = presentOrder((await readOrder(tx, body.id))!);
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
      // The customer by id only: their name, phone and address stay out of the log
      after: {
        ...toSharedOrder(order),
        customerId: order.customer?.id ?? null,
      },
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
