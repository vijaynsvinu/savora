import { saveFloorPlanBodySchema } from '@savora/shared';
import { Router } from 'express';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { getFloorPlan, saveFloorPlan } from './floorPlan.service';

export function createFloorPlanRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();

  router.get(
    '/floor-plan',
    requireStaff,
    requirePermission('table.manage'),
    async (req, res) => {
      res.json(await getFloorPlan(db, getSignedInStaff(req).branchId));
    },
  );

  router.put(
    '/floor-plan',
    requireStaff,
    requirePermission('settings.manage'),
    async (req, res) => {
      const body = saveFloorPlanBodySchema.parse(req.body);

      res.json(await saveFloorPlan(db, getSignedInStaff(req), body));
    },
  );

  return router;
}
