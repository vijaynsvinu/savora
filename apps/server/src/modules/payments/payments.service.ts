import {
  type IBill,
  type IPaymentTakenPayload,
  type IStaffContext,
  type ITableStatusChange,
  type TPayOrderBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import { runOnce } from '../../lib/clientRequests';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import type { TTx } from '../../lib/transaction';
import { issueBill, readBill } from '../bills/bills.service';
import { settleCustomer } from '../customers/points.service';
import { readBranchOrder } from '../orders/billChange';
import { findOpenShift } from '../shifts/shifts.service';

/** A second payment is refused, saying who took the first and where. */
async function assertNotPaid(tx: TTx, orderId: string): Promise<void> {
  const bill = await tx.bill.findUnique({
    where: { orderId },
    select: {
      billNo: true,
      issuedBy: { select: { name: true } },
      paidOnDevice: { select: { name: true } },
    },
  });

  if (!bill) return;

  throw new AppError(409, 'order.closed', 'This bill is already closed.', {
    billNo: bill.billNo,
    paidByName: bill.issuedBy.name,
    paidOnDeviceName: bill.paidOnDevice?.name ?? null,
  });
}

/** Both checks run after the number is taken: the rollback gives it back. */
function assertAmounts(bill: IBill, body: TPayOrderBody): void {
  const { totalPaise } = bill.totals;
  const paidPaise = body.payments.reduce(
    (sum, each) => sum + each.amountPaise,
    0,
  );

  if (body.expectedTotalPaise !== totalPaise || paidPaise !== totalPaise) {
    throw new AppError(
      409,
      'payment.amount_mismatch',
      'The payment does not match the total.',
      { totalPaise },
    );
  }
}

async function freeTable(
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

async function takePayment(
  tx: TTx,
  actor: IStaffContext,
  orderId: string,
  body: TPayOrderBody,
): Promise<void> {
  const { branchId, staffId, deviceId } = actor;

  // 404s for another branch before its bill can be named
  const { customerId } = await readBranchOrder(tx, orderId, branchId);

  // Before the shift check: a bill paid elsewhere says so, even after that day is closed
  await assertNotPaid(tx, orderId);

  const shift = await findOpenShift(tx, branchId);

  if (!shift) {
    throw new AppError(409, 'shift.not_open', 'No shift is open.');
  }

  const bill = await issueBill(tx, actor, orderId);

  assertAmounts(bill, body);

  if (customerId) await settleCustomer(tx, branchId, customerId, bill);

  for (const payment of body.payments) {
    await tx.payment.create({
      data: {
        ...payment,
        reference: payment.reference || null,
        billId: bill.id,
      },
    });
  }

  const cashPaise = body.payments
    .filter((each) => each.method === 'cash')
    .reduce((sum, each) => sum + each.amountPaise, 0);

  await tx.shift.update({
    where: { id: shift.id },
    data: { expectedCashPaise: { increment: cashPaise } },
  });

  const device = await tx.bill.update({
    where: { id: bill.id },
    data: { paidOnDeviceId: deviceId ?? null },
    select: { paidOnDevice: { select: { name: true } } },
  });
  const methods = body.payments.map((each) => each.method);
  const tableId = await freeTable(tx, actor, orderId);
  const payload: IPaymentTakenPayload = {
    orderId,
    billId: bill.id,
    billNo: bill.billNo,
    totalPaise: bill.totals.totalPaise,
    methods,
    tableId,
    tokenNo: bill.tokenNo,
    paidOnDeviceName: device.paidOnDevice?.name ?? null,
  };

  await writeAuditLog(tx, {
    branchId,
    entity: 'bill',
    entityId: bill.id,
    action: 'payment.take',
    userId: staffId,
    after: {
      payments: body.payments.map(({ method, amountPaise }) => ({
        method,
        amountPaise,
      })),
    },
  });
  await saveAndEmitEvent(tx, {
    branchId,
    type: 'payment.taken',
    entity: 'bill',
    entityId: bill.id,
    payload,
    userId: staffId,
  });
}

/**
 * Pays a running bill: its number, the payments, the drawer and the table change together or not at
 * all. The same payment id again answers the saved bill and writes nothing.
 */
export async function payOrder(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  body: TPayOrderBody,
): Promise<{ bill: IBill; isRepeat: boolean }> {
  const { branchId } = actor;
  const { isRepeat } = await runOnce(
    db,
    {
      id: body.paymentId,
      branchId,
      kind: 'order.pay',
      // Only the money: a retry with Print unticked is still the same payment
      body: {
        orderId,
        expectedTotalPaise: body.expectedTotalPaise,
        payments: body.payments.map(({ method, amountPaise }) => ({
          method,
          amountPaise,
        })),
      },
    },
    async (tx) => {
      await takePayment(tx, actor, orderId, body);

      // The answer is read afresh, so no copy of the bill is kept
      return null;
    },
  );
  const { id } = await db.bill.findUniqueOrThrow({
    where: { orderId },
    select: { id: true },
  });

  return { bill: await readBill(db, branchId, id), isRepeat };
}
