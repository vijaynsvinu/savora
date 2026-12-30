import {
  cancelBillBodySchema,
  cancelOrderBodySchema,
  reprintBillBodySchema,
  type IBill,
  type ICancelBillResult,
  type IStaffContext,
} from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import {
  answerFor as answerForOrder,
  canSeeCustomer,
} from '../orders/orderReader';
import { getOrder } from '../orders/orders.service';
import { cancelBill, cancelOrder } from './billChanges.service';
import { printPreBill, readBill, reprintBill } from './bills.service';

const billPathSchema = z.object({ billId: z.uuid() });
const orderPathSchema = z.object({ orderId: z.uuid() });

/**
 * The same people see the customer on a bill as on its order. Payment references are for those
 * who take payments.
 */
export function answerFor(staff: IStaffContext, bill: IBill): IBill {
  const takesPayments = staff.permissions.includes('payment.take');

  return {
    ...bill,
    customer: canSeeCustomer(staff, bill) ? bill.customer : null,
    payments: takesPayments
      ? bill.payments
      : bill.payments.map((each) => ({ ...each, reference: null })),
  };
}

export function createBillsRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();

  router.post(
    '/orders/:orderId/pre-bill',
    requireStaff,
    requirePermission('bill.create'),
    async (req, res) => {
      const { orderId } = orderPathSchema.parse(req.params);
      const staff = getSignedInStaff(req);

      res.json(answerForOrder(staff, await printPreBill(db, staff, orderId)));
    },
  );

  router.get(
    '/bills/:billId',
    requireStaff,
    requirePermission('bill.create'),
    async (req, res) => {
      const { billId } = billPathSchema.parse(req.params);
      const staff = getSignedInStaff(req);

      res.json(answerFor(staff, await readBill(db, staff.branchId, billId)));
    },
  );

  router.post(
    '/bills/:billId/reprint',
    requireStaff,
    requirePermission('bill.reprint'),
    async (req, res) => {
      const { billId } = billPathSchema.parse(req.params);
      const body = reprintBillBodySchema.parse(req.body);
      const staff = getSignedInStaff(req);

      res.json(answerFor(staff, await reprintBill(db, staff, billId, body)));
    },
  );

  router.post(
    '/bills/:billId/cancel',
    requireStaff,
    requirePermission('bill.edit'),
    async (req, res) => {
      const { billId } = billPathSchema.parse(req.params);
      const body = cancelBillBodySchema.parse(req.body);
      const staff = getSignedInStaff(req);

      await cancelBill(db, staff, billId, body);

      const copy = body.copy
        ? await getOrder(db, staff.branchId, body.newOrderId!)
        : null;
      const result: ICancelBillResult = {
        bill: answerFor(staff, await readBill(db, staff.branchId, billId)),
        copy: copy && answerForOrder(staff, copy),
      };

      res.json(result);
    },
  );

  router.post(
    '/orders/:orderId/cancel',
    requireStaff,
    requirePermission('bill.edit'),
    async (req, res) => {
      const { orderId } = orderPathSchema.parse(req.params);
      const body = cancelOrderBodySchema.parse(req.body);
      const staff = getSignedInStaff(req);

      await cancelOrder(db, staff, orderId, body);

      const order = await getOrder(db, staff.branchId, orderId);

      res.json(answerForOrder(staff, order));
    },
  );

  return router;
}
