import {
  reprintBillBodySchema,
  type IBill,
  type IStaffContext,
} from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { canSeeCustomer } from '../orders/orderReader';
import { readBill, reprintBill } from './bills.service';

const billPathSchema = z.object({ billId: z.uuid() });

// The same people see the customer on a bill as on its order
function answerFor(staff: IStaffContext, bill: IBill): IBill {
  return canSeeCustomer(staff, bill) ? bill : { ...bill, customer: null };
}

export function createBillsRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();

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

  return router;
}
