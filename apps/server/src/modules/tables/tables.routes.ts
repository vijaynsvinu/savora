import { moveOrderBodySchema, seatTableBodySchema } from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { answerFor } from '../orders/orderReader';
import { listTables, moveOrder, seatParty } from './tables.service';

const idSchema = z.uuid();

export function createTablesRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();
  const canSee = [requireStaff, requirePermission('bill.create')];
  const canManage = [requireStaff, requirePermission('table.manage')];

  router.get('/tables', ...canSee, async (req, res) => {
    const { branchId, permissions } = getSignedInStaff(req);
    const showGuests = permissions.includes('customer.manage');

    res.json(await listTables(db, branchId, showGuests));
  });

  // A short form of POST /orders for a table, with the same checks
  router.post(
    '/tables/:tableId/seat',
    ...canManage,
    requirePermission('bill.create'),
    async (req, res) => {
      const tableId = idSchema.parse(req.params.tableId);
      const body = seatTableBodySchema.parse(req.body);
      const staff = getSignedInStaff(req);
      const { order, isNew } = await seatParty(db, staff, tableId, body);

      res.status(isNew ? 201 : 200).json(answerFor(staff, order));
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
