import { saveSettingBodySchema } from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { createAuthenticateStaff } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import {
  getNumberingPreview,
  listSettings,
  saveSetting,
} from './settings.service';

const settingKeySchema = z.string().min(1).max(60);

export function createSettingsRouter(db: TDb, jwtSecret: string): Router {
  const router = Router();
  const requireStaff = createAuthenticateStaff(db, jwtSecret);

  // Everyone signed in reads the settings their screens need
  router.get('/settings', requireStaff, async (req, res) => {
    res.json(await listSettings(db, req.staff!.branchId));
  });

  router.put(
    '/settings/:key',
    requireStaff,
    requirePermission('settings.manage'),
    async (req, res) => {
      const key = settingKeySchema.parse(req.params.key);
      const body = saveSettingBodySchema.parse(req.body);

      res.json(await saveSetting(db, req.staff!, key, body));
    },
  );

  router.get(
    '/numbering/preview',
    requireStaff,
    requirePermission('settings.manage'),
    async (req, res) => {
      res.json(await getNumberingPreview(db, req.staff!.branchId));
    },
  );

  return router;
}
