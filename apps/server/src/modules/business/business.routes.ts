import {
  saveBranchBodySchema,
  saveBusinessBodySchema,
  saveTaxRatesBodySchema,
} from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import {
  getBusiness,
  listTaxRates,
  saveBranch,
  saveBusiness,
  saveTaxRates,
} from './business.service';

const branchIdSchema = z.uuid();

export function createBusinessRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();
  const canManage = [requireStaff, requirePermission('settings.manage')];

  // Everyone signed in reads what their screens need
  router.get('/business', requireStaff, async (req, res) => {
    res.json(await getBusiness(db, getSignedInStaff(req).branchId));
  });

  router.put('/business', ...canManage, async (req, res) => {
    const body = saveBusinessBodySchema.parse(req.body);

    res.json(await saveBusiness(db, getSignedInStaff(req), body));
  });

  router.put('/branches/:branchId', ...canManage, async (req, res) => {
    const branchId = branchIdSchema.parse(req.params.branchId);
    const body = saveBranchBodySchema.parse(req.body);

    res.json(await saveBranch(db, getSignedInStaff(req), branchId, body));
  });

  router.get('/tax-rates', requireStaff, async (_req, res) => {
    res.json(await listTaxRates(db));
  });

  router.put('/tax-rates', ...canManage, async (req, res) => {
    const body = saveTaxRatesBodySchema.parse(req.body);

    res.json(await saveTaxRates(db, getSignedInStaff(req), body));
  });

  return router;
}
