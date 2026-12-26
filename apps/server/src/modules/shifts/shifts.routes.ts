import { openShiftBodySchema } from '@savora/shared';
import { Router } from 'express';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { getCurrentShift, openShift } from './shifts.service';

export function createShiftsRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();
  const canTakeMoney = [requireStaff, requirePermission('payment.take')];

  router.get('/shifts/current', ...canTakeMoney, async (req, res) => {
    res.json(await getCurrentShift(db, getSignedInStaff(req).branchId));
  });

  router.post('/shifts', ...canTakeMoney, async (req, res) => {
    const body = openShiftBodySchema.parse(req.body);

    res.status(201).json(await openShift(db, getSignedInStaff(req), body));
  });

  return router;
}
