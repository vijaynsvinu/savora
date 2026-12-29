import { saveSettingBodySchema } from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import {
  getNumberingPreview,
  listSettingsFor,
  saveSetting,
} from './settings.service';

const settingKeySchema = z.string().min(1).max(60);

export function createSettingsRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();

  // Everyone signed in reads the settings their screens need, and only the parts their role may see
  router.get('/settings', requireStaff, async (req, res) => {
    res.json(await listSettingsFor(db, getSignedInStaff(req)));
  });

  router.put(
    '/settings/:key',
    requireStaff,
    requirePermission('settings.manage'),
    async (req, res) => {
      const key = settingKeySchema.parse(req.params.key);
      const body = saveSettingBodySchema.parse(req.body);

      res.json(await saveSetting(db, getSignedInStaff(req), key, body));
    },
  );

  router.get(
    '/numbering/preview',
    requireStaff,
    requirePermission('settings.manage'),
    async (req, res) => {
      res.json(await getNumberingPreview(db, getSignedInStaff(req).branchId));
    },
  );

  return router;
}
