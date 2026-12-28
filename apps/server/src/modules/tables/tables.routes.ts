import { moveOrderBodySchema, seatTableBodySchema } from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { answerFor } from '../orders/orderReader';
import { createOrder } from '../orders/orders.service';
import { listTables, moveOrder } from './tables.service';

const idSchema = z.uuid();

export function createTablesRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();
  const canSee = [requireStaff, requirePermission('bill.create')];
  const canManage = [requireStaff, requirePermission('table.manage')];

  router.get('/tables', ...canSee, async (req, res) => {
    res.json(await listTables(db, getSignedInStaff(req).branchId));
  });

  // A short form of POST /orders for a table, with the same checks
  router.post(
    '/tables/:tableId/seat',
    ...canManage,
    requirePermission('bill.create'),
    async (req, res) => {
      const tableId = idSchema.parse(req.params.tableId);
      const { orderId, guests } = seatTableBodySchema.parse(req.body);
      const staff = getSignedInStaff(req);
      const { order, isNew } = await createOrder(db, staff, {
        id: orderId,
        orderType: 'table',
        tableId,
        guests,
      });

      res.status(isNew ? 201 : 200).json(order);
    },
  );

  router.post('/orders/:orderId/move', ...canManage, async (req, res) => {
    const orderId = idSchema.parse(req.params.orderId);
    const body = moveOrderBodySchema.parse(req.body);
    const staff = getSignedInStaff(req);

    res.json(answerFor(staff, await moveOrder(db, staff, orderId, body)));
  });

  return router;
}
