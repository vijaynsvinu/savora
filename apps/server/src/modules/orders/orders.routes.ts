import { addOrderLineBodySchema, createOrderBodySchema } from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { toSharedOrder } from './orderReader';
import { addOrderLine } from './orderLines.service';
import { createOrder, getOrder } from './orders.service';

const orderIdSchema = z.uuid();

export function createOrdersRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();
  const canBill = [requireStaff, requirePermission('bill.create')];

  router.post('/orders', ...canBill, async (req, res) => {
    const body = createOrderBodySchema.parse(req.body);
    const { order, isNew } = await createOrder(db, getSignedInStaff(req), body);

    res.status(isNew ? 201 : 200).json(order);
  });

  router.get('/orders/:orderId', ...canBill, async (req, res) => {
    const orderId = orderIdSchema.parse(req.params.orderId);

    res.json(await getOrder(db, getSignedInStaff(req).branchId, orderId));
  });

  router.post(
    '/orders/:orderId/lines',
    requireStaff,
    requirePermission('bill.edit'),
    async (req, res) => {
      const orderId = orderIdSchema.parse(req.params.orderId);
      const body = addOrderLineBodySchema.parse(req.body);
      const staff = getSignedInStaff(req);
      const { order, isNew } = await addOrderLine(db, staff, orderId, body);

      // The customer's details are for bill.create, as on GET
      const answer = staff.permissions.includes('bill.create')
        ? order
        : toSharedOrder(order);

      res.status(isNew ? 201 : 200).json(answer);
    },
  );

  return router;
}
