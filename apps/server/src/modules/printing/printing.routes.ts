import { savePrinterBodySchema, saveStationsBodySchema } from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requireAnyPermission, requirePermission } from '../../lib/permissions';
import {
  createPrinter,
  listPrinters,
  removePrinter,
  testPrinter,
  updatePrinter,
} from './printers.service';
import { listStations, saveStations } from './stations.service';

const printerIdSchema = z.uuid();

export function createPrintingRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();
  const canManage = [requireStaff, requirePermission('settings.manage')];

  router.get('/printers', ...canManage, async (req, res) => {
    res.json(await listPrinters(db, getSignedInStaff(req).branchId));
  });

  router.post('/printers', ...canManage, async (req, res) => {
    const body = savePrinterBodySchema.parse(req.body);

    res.status(201).json(await createPrinter(db, getSignedInStaff(req), body));
  });

  router.put('/printers/:printerId', ...canManage, async (req, res) => {
    const printerId = printerIdSchema.parse(req.params.printerId);
    const body = savePrinterBodySchema.parse(req.body);

    res.json(await updatePrinter(db, getSignedInStaff(req), printerId, body));
  });

  router.delete('/printers/:printerId', ...canManage, async (req, res) => {
    const printerId = printerIdSchema.parse(req.params.printerId);

    await removePrinter(db, getSignedInStaff(req), printerId);
    res.status(204).end();
  });

  router.post('/printers/:printerId/test', ...canManage, async (req, res) => {
    const printerId = printerIdSchema.parse(req.params.printerId);

    res.json(await testPrinter(db, getSignedInStaff(req).branchId, printerId));
  });

  router.get(
    '/stations',
    requireStaff,
    requireAnyPermission('kot.view', 'settings.manage', 'menu.manage'),
    async (req, res) => {
      res.json(await listStations(db, getSignedInStaff(req).branchId));
    },
  );

  router.put('/stations', ...canManage, async (req, res) => {
    const body = saveStationsBodySchema.parse(req.body);

    res.json(await saveStations(db, getSignedInStaff(req), body));
  });

  return router;
}
