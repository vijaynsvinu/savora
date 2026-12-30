import {
  isOrderTypeOffered,
  newId,
  orderLifecycle,
  type IBillCancelledPayload,
  type IOrderEvent,
  type IStaffContext,
  type TCancelBillBody,
  type TCancelOrderBody,
  type TOrderStatus,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import { runOnce } from '../../lib/clientRequests';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { idReused } from '../../lib/ownIds';
import type { TTx } from '../../lib/transaction';
import { verifyApprover, type IApproval } from '../auth/approver';
import { reverseCustomer } from '../customers/points.service';
import { assertOrderOpen, readBranchOrder } from '../orders/billChange';
import { presentOrder, readOrder, toSharedOrder } from '../orders/orderReader';
import { seatTable, takeToken } from '../orders/orders.service';
import {
  readBillingRules,
  readServiceStyle,
} from '../settings/settings.service';
import { findOpenShift } from '../shifts/shifts.service';
import { freeTable } from '../tables/freeTable';

const PERMISSION = 'bill.cancel';

/**
 * Who allowed it, when it was not the person. Checked here and not on the route, which would
 * refuse a cashier before a manager could type their PIN.
 */
async function approveCancel(
  db: TDb,
  actor: IStaffContext,
  body: IApproval,
): Promise<string | null> {
  if (actor.permissions.includes(PERMISSION)) return null;

  const approverId = await verifyApprover(db, actor, body, PERMISSION);

  if (!approverId) {
    throw new AppError(403, 'cancel.needs_approval', 'This needs a manager.');
  }

  return approverId;
}

/** The reason as it is saved, with the note when there is one. */
async function readReason(
  tx: TTx,
  branchId: string,
  { reason, note }: { reason: string; note?: string },
): Promise<string> {
  const { cancelReasons } = await readBillingRules(tx, branchId);

  if (!cancelReasons.includes(reason)) {
    throw new AppError(
      400,
      'cancel.reason_unknown',
      'Pick a reason from the list.',
    );
  }

  return note ? `${reason}: ${note}` : reason;
}

async function sendCancelled(
  tx: TTx,
  actor: IStaffContext,
  cancelled: Omit<IBillCancelledPayload, 'byName'>,
): Promise<void> {
  const { branchId, staffId } = actor;
  const { name } = await tx.staff.findUniqueOrThrow({
    where: { id: staffId },
    select: { name: true },
  });
  const payload: IBillCancelledPayload = { ...cancelled, byName: name };

  await saveAndEmitEvent(tx, {
    branchId,
    type: 'bill.cancelled',
    entity: cancelled.billId ? 'bill' : 'order',
    entityId: cancelled.billId ?? cancelled.orderId,
    payload,
    userId: staffId,
  });
}

/**
 * A new running bill with the cancelled one's dishes, as they were sold and not sent to the kitchen
 * again. Discounts and points are given afresh. A table bill goes back to its table only if that
 * is still free; otherwise it becomes a parcel.
 */
async function copyOrder(
  tx: TTx,
  actor: IStaffContext,
  orderId: string,
  newOrderId: string,
  shiftId: string,
): Promise<void> {
  const { branchId, staffId } = actor;

  if (await tx.order.findUnique({ where: { id: newOrderId } })) {
    throw idReused();
  }

  const old = (await readOrder(tx, orderId))!;
  const { style, tokens } = await readServiceStyle(tx, branchId);
  // A table bill stays at its table only while tables are still in use
  const table =
    old.tableId && isOrderTypeOffered(style, 'table')
      ? await tx.diningTable.findFirst({
          where: {
            id: old.tableId,
            branchId,
            deletedAt: null,
            currentOrderId: null,
          },
          select: { id: true },
        })
      : null;
  const isMoved = old.orderType === 'table' && !table;
  const orderType = isMoved ? 'parcel' : old.orderType;
  const hasToken = orderType === 'token' || orderType === 'parcel';

  await tx.order.create({
    data: {
      id: newOrderId,
      branchId,
      orderType,
      tableId: table?.id ?? null,
      guests: table ? old.guests : null,
      tokenKind: isMoved ? 'parcel' : old.tokenKind,
      tokenNo: hasToken ? await takeToken(tx, branchId, tokens) : null,
      customerId: old.customerId,
      customerName: old.customerName,
      customerPhone: old.customerPhone,
      deliveryAddress: old.deliveryAddress,
      gstScheme: old.gstScheme,
      priceMode: old.priceMode,
      roundOff: old.roundOff,
      shiftId,
      createdById: staffId,
    },
  });

  const lines = await tx.orderLine.findMany({
    where: { orderId, status: 'active', deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      addons: { where: { deletedAt: null }, orderBy: { id: 'asc' } },
      choices: { where: { deletedAt: null }, orderBy: { id: 'asc' } },
    },
  });

  for (const line of lines) {
    await tx.orderLine.create({
      data: {
        id: newId(),
        orderId: newOrderId,
        variantId: line.variantId,
        categoryId: line.categoryId,
        itemName: line.itemName,
        unitPricePaise: line.unitPricePaise,
        taxRateBp: line.taxRateBp,
        quantity: line.quantity,
        sentQuantity: line.quantity,
        note: line.note,
        addons: {
          create: line.addons.map(
            ({ addonId, quantity, name, pricePaise }) => ({
              addonId,
              quantity,
              name,
              pricePaise,
            }),
          ),
        },
        choices: {
          create: line.choices.map((each) => ({
            comboChoiceOptionId: each.comboChoiceOptionId,
            variantId: each.variantId,
            name: each.name,
            extraPricePaise: each.extraPricePaise,
          })),
        },
      },
    });
  }

  const order = presentOrder((await readOrder(tx, newOrderId))!);
  const payload: IOrderEvent = {
    order: toSharedOrder(order),
    byName: order.createdBy.name,
  };

  await writeAuditLog(tx, {
    branchId,
    entity: 'order',
    entityId: newOrderId,
    action: 'order.create',
    userId: staffId,
    after: { copyOfOrderId: orderId },
  });
  await saveAndEmitEvent(tx, {
    branchId,
    type: 'bill.created',
    entity: 'order',
    entityId: newOrderId,
    payload,
    userId: staffId,
  });

  if (order.table) {
    await seatTable(tx, actor, { ...order, table: order.table }, true);
  }
}

/** Only cash leaves the drawer, and from today's shift, even for a bill of a closed one. */
async function cancelPaidBill(
  tx: TTx,
  actor: IStaffContext,
  billId: string,
  body: TCancelBillBody,
  approvedById: string | null,
): Promise<void> {
  const { branchId, staffId } = actor;
  const bill = await tx.bill.findFirstOrThrow({
    where: { id: billId, branchId },
    select: {
      orderId: true,
      billNo: true,
      totalPaise: true,
      order: { select: { customerId: true } },
      payments: {
        where: { deletedAt: null },
        select: { method: true, amountPaise: true },
      },
    },
  });
  const reason = await readReason(tx, branchId, body);
  // Claimed by its status, so two cancels at once give the money back once
  const { count } = await tx.bill.updateMany({
    where: { id: billId, status: 'paid' },
    data: {
      status: 'cancelled',
      cancelledAt: new Date(),
      cancelReason: reason,
    },
  });

  if (count === 0) {
    throw new AppError(
      409,
      'bill.already_cancelled',
      'This bill is already cancelled.',
    );
  }

  const shift = await findOpenShift(tx, branchId);
  const cashPaise = bill.payments
    .filter((each) => each.method === 'cash')
    .reduce((sum, each) => sum + each.amountPaise, 0);

  if (shift && cashPaise) {
    await tx.shift.update({
      where: { id: shift.id },
      data: { expectedCashPaise: { decrement: cashPaise } },
    });
  }

  if (bill.order.customerId) {
    await reverseCustomer(tx, actor, bill.order.customerId, billId);
  }

  if (body.copy) {
    if (!shift) {
      throw new AppError(409, 'shift.not_open', 'No shift is open.');
    }

    await copyOrder(tx, actor, bill.orderId, body.newOrderId!, shift.id);
  }

  await writeAuditLog(tx, {
    branchId,
    entity: 'bill',
    entityId: billId,
    action: 'bill.cancel',
    userId: staffId,
    before: { status: 'paid', totalPaise: bill.totalPaise },
    after: {
      status: 'cancelled',
      reason,
      approvedById,
      cashGivenBackPaise: cashPaise,
      shiftId: shift?.id ?? null,
      copyOrderId: body.copy ? body.newOrderId : null,
    },
  });
  await sendCancelled(tx, actor, {
    orderId: bill.orderId,
    billId,
    billNo: bill.billNo,
    reason,
  });
}

/**
 * Cancels a paid bill, which keeps its number, totals and payments. The same request id again
 * changes nothing and asks for no PIN.
 */
export async function cancelBill(
  db: TDb,
  actor: IStaffContext,
  billId: string,
  body: TCancelBillBody,
): Promise<void> {
  const { branchId } = actor;

  // The copy opens a bill, which the route's permission alone does not allow
  if (body.copy && !actor.permissions.includes('bill.create')) {
    throw new AppError(
      403,
      'auth.forbidden',
      'You are not allowed to do this.',
    );
  }

  const bill = await db.bill.findFirst({
    where: { id: billId, branchId, deletedAt: null },
    select: { status: true },
  });

  if (!bill) {
    throw new AppError(404, 'request.not_found', 'Bill not found.');
  }

  // A cancelled bill asks no one: it is a resend, or is refused below
  const approvedById =
    bill.status === 'paid' ? await approveCancel(db, actor, body) : null;
  const { requestId, reason, note, copy, newOrderId } = body;

  await runOnce(
    db,
    {
      id: requestId,
      branchId,
      kind: 'bill.cancel',
      // Never the PIN
      body: { billId, reason, note, copy, newOrderId },
    },
    async (tx) => {
      await cancelPaidBill(tx, actor, billId, body, approvedById);

      return null;
    },
  );
}

/** Throws away a running bill before payment and frees its table. */
export async function cancelOrder(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  body: TCancelOrderBody,
): Promise<void> {
  const { branchId, staffId } = actor;
  const order = await db.order.findFirst({
    where: { id: orderId, branchId, deletedAt: null },
    select: { status: true },
  });

  if (!order) {
    throw new AppError(404, 'request.not_found', 'Bill not found.');
  }

  const isRunning = orderLifecycle.canMove(
    order.status as TOrderStatus,
    'cancelled',
  );
  const approvedById = isRunning ? await approveCancel(db, actor, body) : null;
  const { requestId, note } = body;

  await runOnce(
    db,
    {
      id: requestId,
      branchId,
      kind: 'order.cancel',
      body: { orderId, reason: body.reason, note },
    },
    async (tx) => {
      const row = await readBranchOrder(tx, orderId, branchId);

      assertOrderOpen(row);

      const reason = await readReason(tx, branchId, body);

      await tx.order.update({
        where: { id: orderId },
        data: { status: 'cancelled' },
      });
      const tableId = await freeTable(tx, actor, orderId);

      await writeAuditLog(tx, {
        branchId,
        entity: 'order',
        entityId: orderId,
        action: 'order.cancel',
        userId: staffId,
        before: {
          status: row.status,
          totalPaise: presentOrder(row).totals.totalPaise,
        },
        after: { status: 'cancelled', reason, approvedById, tableId },
      });
      await sendCancelled(tx, actor, {
        orderId,
        billId: null,
        billNo: null,
        reason,
      });

      return null;
    },
  );
}
