import {
  addOrderLineBodySchema,
  createOrderBodySchema,
  listOpenOrdersQuerySchema,
  updateOrderLineBodySchema,
  type IOrder,
  type IStaffContext,
} from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { holdOrder, listOpenOrders, resumeOrder } from './openOrders.service';
import { toSharedOrder } from './orderReader';
import { removeOrderLine, updateOrderLine } from './orderLineChanges.service';
import { addOrderLine } from './orderLines.service';
import { createOrder, getOrder } from './orders.service';

const orderIdSchema = z.uuid();
const linePathSchema = z.object({ orderId: z.uuid(), lineId: z.uuid() });

/** The customer's details are for bill.create, as on GET. */
function toAnswer(staff: IStaffContext, order: IOrder) {
  return staff.permissions.includes('bill.create')
    ? order
    : toSharedOrder(order);
}

export function createOrdersRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();
  const canBill = [requireStaff, requirePermission('bill.create')];
  const canEdit = [requireStaff, requirePermission('bill.edit')];

  router.post('/orders', ...canBill, async (req, res) => {
    const body = createOrderBodySchema.parse(req.body);
    const { order, isNew } = await createOrder(db, getSignedInStaff(req), body);

    res.status(isNew ? 201 : 200).json(order);
  });

  router.get('/orders', ...canBill, async (req, res) => {
    const { status } = listOpenOrdersQuerySchema.parse(req.query);
    const { branchId } = getSignedInStaff(req);

    res.json(await listOpenOrders(db, branchId, status));
  });

  router.get('/orders/:orderId', ...canBill, async (req, res) => {
    const orderId = orderIdSchema.parse(req.params.orderId);

    res.json(await getOrder(db, getSignedInStaff(req).branchId, orderId));
  });

  router.post('/orders/:orderId/lines', ...canEdit, async (req, res) => {
    const orderId = orderIdSchema.parse(req.params.orderId);
    const body = addOrderLineBodySchema.parse(req.body);
    const staff = getSignedInStaff(req);
    const { order, isNew } = await addOrderLine(db, staff, orderId, body);

    res.status(isNew ? 201 : 200).json(toAnswer(staff, order));
  });

  router.patch(
    '/orders/:orderId/lines/:lineId',
    ...canEdit,
    async (req, res) => {
      const { orderId, lineId } = linePathSchema.parse(req.params);
      const body = updateOrderLineBodySchema.parse(req.body);
      const staff = getSignedInStaff(req);
      const order = await updateOrderLine(db, staff, orderId, lineId, body);

      res.json(toAnswer(staff, order));
    },
  );

  router.delete(
    '/orders/:orderId/lines/:lineId',
    ...canEdit,
    async (req, res) => {
      const { orderId, lineId } = linePathSchema.parse(req.params);
      const staff = getSignedInStaff(req);
      const order = await removeOrderLine(db, staff, orderId, lineId);

      res.json(toAnswer(staff, order));
    },
  );

  for (const [action, move] of [
    ['hold', holdOrder],
    ['resume', resumeOrder],
  ] as const) {
    router.post(`/orders/:orderId/${action}`, ...canEdit, async (req, res) => {
      const orderId = orderIdSchema.parse(req.params.orderId);
      const staff = getSignedInStaff(req);

      res.json(toAnswer(staff, await move(db, staff, orderId)));
    });
  }

  return router;
}
