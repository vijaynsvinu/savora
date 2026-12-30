import {
  deriveTableStatus,
  formatBillNumber,
  getBusinessDate,
  getBusinessDay,
  fitsBillNumber,
  orderLifecycle,
  type IBill,
  type IOrder,
  type IStaffContext,
  type ITableStatusChange,
  type TBillStatus,
  type TOrderStatus,
  type TPaymentMethod,
  type TReprintBillBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import { runOnce } from '../../lib/clientRequests';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { getPeriodKey, takeNextNumber } from '../../lib/numbering';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { assertOrderOpen, readBranchOrder } from '../orders/billChange';
import { presentOrder, readOrder } from '../orders/orderReader';
import { readNumbering, readServiceStyle } from '../settings/settings.service';

/** An issued bill and its dishes are locked, so its order is read back as it was sold. */
export async function readBill(
  db: TDb | TTx,
  branchId: string,
  billId: string,
): Promise<IBill> {
  const bill = await db.bill.findFirst({
    where: { id: billId, branchId, deletedAt: null },
    include: {
      issuedBy: { select: { id: true, name: true } },
      discounts: { select: { id: true, amountPaise: true } },
      payments: {
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          method: true,
          amountPaise: true,
          tenderedPaise: true,
          reference: true,
        },
      },
    },
  });

  if (!bill) {
    throw new AppError(404, 'request.not_found', 'Bill not found.');
  }

  // No relation: the points rows keep only the bill's id
  const earned = await db.customerPoints.findMany({
    where: { billId, reason: 'earned', deletedAt: null },
    select: { points: true },
  });
  const order = presentOrder((await readOrder(db, bill.orderId))!);
  // A cancelled dish is not on the bill, so its place in the net amounts goes too
  const charged = order.lines.map((line) => line.status === 'active');
  const savedPaise = new Map(
    bill.discounts.map((each) => [each.id, each.amountPaise]),
  );

  return {
    id: bill.id,
    orderId: bill.orderId,
    billNo: bill.billNo,
    // The CHECK in the migration keeps it to the two
    status: bill.status as TBillStatus,
    orderType: order.orderType,
    tableLabel: bill.tableLabel,
    tokenNo: order.tokenNo,
    lines: order.lines.filter((_line, index) => charged[index]),
    // The saved amounts are the invoice. The rest is worked out again for the tax lines
    totals: {
      ...order.totals,
      lineNetAmountsPaise: order.totals.lineNetAmountsPaise.filter(
        (_amount, index) => charged[index],
      ),
      subtotalPaise: bill.subtotalPaise,
      discountPaise: bill.discountPaise,
      pointsPaise: bill.pointsPaise,
      taxableValuePaise: bill.taxableValuePaise,
      cgstPaise: bill.cgstPaise,
      sgstPaise: bill.sgstPaise,
      roundOffPaise: bill.roundOffPaise,
      totalPaise: bill.totalPaise,
    },
    discounts: order.discounts.map((each) => ({
      ...each,
      amountPaise: savedPaise.get(each.id) ?? each.amountPaise,
    })),
    payments: bill.payments.map((each) => ({
      ...each,
      // The CHECK in the migration keeps it to the three
      method: each.method as TPaymentMethod,
      changePaise: each.tenderedPaise
        ? each.tenderedPaise - each.amountPaise
        : 0,
    })),
    pointsEarned: earned.reduce((sum, each) => sum + each.points, 0),
    customer: order.customer,
    printCount: bill.printCount,
    invoiceDate: bill.invoiceDate,
    businessDay: bill.businessDay,
    issuedAt: bill.issuedAt.toISOString(),
    issuedBy: bill.issuedBy,
    cancelledAt: bill.cancelledAt?.toISOString() ?? null,
    cancelReason: bill.cancelReason,
  };
}

/**
 * A pre-bill and a bill both need a running bill with dishes on it, all sent to the kitchen. Only a
 * token or parcel paid first goes there at payment, so it can't be asked to send before.
 */
async function assertBillable(
  tx: TTx,
  branchId: string,
  order: IOrder,
): Promise<void> {
  const status: TOrderStatus = order.status;

  assertOrderOpen(order);

  if (!orderLifecycle.canMove(status, 'billed')) {
    throw new AppError(409, 'order.held', 'Resume this bill first.');
  }

  if (!order.lines.some((line) => line.status === 'active')) {
    throw new AppError(409, 'order.empty', 'This bill has no dishes.');
  }

  if (order.unsentCount === 0) return;

  const isPaidFirst =
    (order.orderType === 'token' || order.orderType === 'parcel') &&
    (await readServiceStyle(tx, branchId)).tokens.payFirst;

  if (!isPaidFirst) {
    throw new AppError(
      409,
      'order.unsent_items',
      'Send the dishes to the kitchen first.',
    );
  }
}

async function assertCanBill(
  tx: TTx,
  branchId: string,
  order: IOrder,
): Promise<void> {
  await assertBillable(tx, branchId, order);

  const branch = await tx.branch.findUniqueOrThrow({
    where: { id: branchId },
    select: { fssaiNo: true },
  });

  // The law wants it on every bill
  if (!branch.fssaiNo) {
    throw new AppError(
      409,
      'branch.fssai_missing',
      'Add the FSSAI number in the business settings first.',
    );
  }
}

/** The table now waits for its bill. A late kitchen ticket still shows first. */
async function markWantsBill(
  tx: TTx,
  actor: IStaffContext,
  tableId: string,
  orderId: string,
): Promise<void> {
  const { branchId, staffId } = actor;
  const table = await tx.diningTable.findFirstOrThrow({
    where: { id: tableId, branchId, currentOrderId: orderId },
    select: { status: true },
  });
  const status = deriveTableStatus({
    hasOrder: true,
    // Nothing is left to send, so every dish has gone to the kitchen
    hasSentKot: true,
    hasReadyKot: table.status === 'food_ready',
    hasLateKot: table.status === 'late',
    preBillPrinted: true,
  });

  if (status === table.status) return;

  const change: ITableStatusChange = { tableId, status, orderId };

  await tx.diningTable.update({ where: { id: tableId }, data: { status } });
  await saveAndEmitEvent(tx, {
    branchId,
    type: 'table.status',
    entity: 'table',
    entityId: tableId,
    payload: change,
    userId: staffId,
  });
}

/**
 * The bill a guest checks before paying: it takes no number and saves no totals. The print itself
 * comes with the printing work (6.1).
 */
export async function printPreBill(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
): Promise<IOrder> {
  const { branchId, staffId } = actor;

  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, branchId);
    const order = presentOrder(row);

    await assertBillable(tx, branchId, order);

    if (row.tableId) {
      await markWantsBill(tx, actor, row.tableId, orderId);
    }

    await writeAuditLog(tx, {
      branchId,
      entity: 'order',
      entityId: orderId,
      action: 'order.pre_bill',
      userId: staffId,
      after: { totalPaise: order.totals.totalPaise },
    });

    return order;
  });
}

/**
 * Gives the order its bill number and saves its totals. Payment calls this inside its own
 * transaction, so a payment that fails uses no number, and sends `payment.taken` for the screens.
 */
export async function issueBill(
  tx: TTx,
  actor: IStaffContext,
  orderId: string,
  now: Date = new Date(),
): Promise<IBill> {
  const { branchId, staffId } = actor;
  const row = await readBranchOrder(tx, orderId, branchId);
  const order = presentOrder(row);

  await assertCanBill(tx, branchId, order);

  const numbering = await readNumbering(tx, branchId);
  // The GST invoice date, year and number go by the calendar in India, never by the shift
  const invoiceDate = getBusinessDate(now);
  const financialYear = getPeriodKey('financial_year', now);
  const billSeq = await takeNextNumber(tx, {
    branchId,
    series: 'bill',
    periodKey: getPeriodKey(numbering.bill.restart, now),
  });
  // A format saved long ago can run out of room: say so, rather than fail every payment unexplained
  if (!fitsBillNumber(numbering.bill, invoiceDate, billSeq)) {
    throw new AppError(
      409,
      'bill.number_too_long',
      'The bill number is too long. Shorten its format in Settings.',
    );
  }

  const { totals } = order;
  const bill = await tx.bill.create({
    data: {
      branchId,
      orderId,
      billNo: formatBillNumber(numbering.bill, invoiceDate, billSeq),
      financialYear,
      billSeq,
      businessDay: getBusinessDay(now),
      invoiceDate,
      tableLabel: order.table?.label ?? null,
      subtotalPaise: totals.subtotalPaise,
      discountPaise: totals.discountPaise,
      pointsPaise: totals.pointsPaise,
      taxableValuePaise: totals.taxableValuePaise,
      cgstPaise: totals.cgstPaise,
      sgstPaise: totals.sgstPaise,
      roundOffPaise: totals.roundOffPaise,
      totalPaise: totals.totalPaise,
      issuedAt: now,
      issuedById: staffId,
    },
    select: { id: true, billNo: true },
  });

  for (const discount of order.discounts) {
    await tx.billDiscount.update({
      where: { id: discount.id },
      data: { billId: bill.id, amountPaise: discount.amountPaise },
    });
  }

  await tx.order.update({
    where: { id: orderId },
    data: { status: 'billed' },
  });
  await writeAuditLog(tx, {
    branchId,
    entity: 'bill',
    entityId: bill.id,
    action: 'bill.issue',
    userId: staffId,
    after: {
      orderId,
      billNo: bill.billNo,
      totalPaise: totals.totalPaise,
      discountPaise: totals.discountPaise,
      pointsPaise: totals.pointsPaise,
    },
  });

  return readBill(tx, branchId, bill.id);
}

/** Counts one more print. The print itself comes with the printing work (6.1). */
export async function reprintBill(
  db: TDb,
  actor: IStaffContext,
  billId: string,
  { requestId }: TReprintBillBody,
): Promise<IBill> {
  const { branchId, staffId } = actor;

  await runOnce(
    db,
    { id: requestId, branchId, kind: 'bill.reprint', body: { billId } },
    async (tx) => {
      // 404s for another branch before anything is written
      await readBill(tx, branchId, billId);

      const { printCount } = await tx.bill.update({
        where: { id: billId },
        data: { printCount: { increment: 1 } },
        select: { printCount: true },
      });
      await writeAuditLog(tx, {
        branchId,
        entity: 'bill',
        entityId: billId,
        action: 'bill.reprint',
        userId: staffId,
        before: { printCount: printCount - 1 },
        after: { printCount },
      });

      // The answer is read afresh, so no copy of the bill is kept
      return null;
    },
  );

  return readBill(db, branchId, billId);
}
