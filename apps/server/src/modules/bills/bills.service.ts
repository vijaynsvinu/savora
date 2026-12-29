import {
  formatBillNumber,
  getBusinessDate,
  getBusinessDay,
  fitsBillNumber,
  orderLifecycle,
  type IBill,
  type IOrder,
  type IStaffContext,
  type TBillStatus,
  type TOrderStatus,
  type TReprintBillBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import { runOnce } from '../../lib/clientRequests';
import type { TDb } from '../../lib/db';
import { getPeriodKey, takeNextNumber } from '../../lib/numbering';
import type { TTx } from '../../lib/transaction';
import { assertOrderOpen, readBranchOrder } from '../orders/billChange';
import { presentOrder, readOrder } from '../orders/orderReader';
import { readNumbering } from '../settings/settings.service';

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
    },
  });

  if (!bill) {
    throw new AppError(404, 'request.not_found', 'Bill not found.');
  }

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
    customer: order.customer,
    printCount: bill.printCount,
    invoiceDate: bill.invoiceDate,
    businessDay: bill.businessDay,
    issuedAt: bill.issuedAt.toISOString(),
    issuedBy: bill.issuedBy,
  };
}

async function assertCanBill(
  tx: TTx,
  branchId: string,
  status: TOrderStatus,
  order: IOrder,
): Promise<void> {
  assertOrderOpen(order);

  if (!orderLifecycle.canMove(status, 'billed')) {
    throw new AppError(409, 'order.held', 'Resume this bill first.');
  }

  if (!order.lines.some((line) => line.status === 'active')) {
    throw new AppError(409, 'order.empty', 'This bill has no dishes.');
  }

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

  await assertCanBill(tx, branchId, order.status, order);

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
