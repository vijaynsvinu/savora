import { joinDeviceBodySchema, updateDeviceBodySchema } from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { createAuthenticateStaff } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { createRequireDevice } from '../../lib/deviceAuth';
import { requirePermission } from '../../lib/permissions';
import {
  approveDevice,
  blockDevice,
  getDevice,
  listDevices,
  makePairingCode,
  requestJoin,
  updateDevice,
} from './devices.service';

const deviceIdSchema = z.uuid();

export function createDevicesRouter(db: TDb, jwtSecret: string): Router {
  const router = Router();
  const requireStaff = createAuthenticateStaff(db, jwtSecret);
  const canManage = [requireStaff, requirePermission('device.manage')];
  // A device that is still waiting may ask who it is, so it can see when it is approved
  const requireDeviceEvenIfPending = createRequireDevice(db, {
    allowPending: true,
  });

  router.post('/devices/pairing-code', ...canManage, async (req, res) => {
    const staff = req.staff!;

    res.status(201).json(
      await makePairingCode(db, {
        staffId: staff.staffId,
        branchId: staff.branchId,
        requestOrigin: `${req.protocol}://${req.get('host') ?? ''}`,
      }),
    );
  });

  // Needs a code instead of a sign-in: the code is the proof that the owner allowed it
  router.post('/devices/join', async (req, res) => {
    const body = joinDeviceBodySchema.parse(req.body);

    res.status(201).json(await requestJoin(db, body));
  });

  router.get('/devices/me', requireDeviceEvenIfPending, async (req, res) => {
    const device = req.device!;

    res.json(await getDevice(db, device.branchId, device.id));
  });

  router.get('/devices', ...canManage, async (req, res) => {
    res.json(await listDevices(db, req.staff!.branchId));
  });

  router.post('/devices/:deviceId/approve', ...canManage, async (req, res) => {
    const deviceId = deviceIdSchema.parse(req.params.deviceId);

    res.json(await approveDevice(db, req.staff!, deviceId));
  });

  router.post('/devices/:deviceId/block', ...canManage, async (req, res) => {
    const deviceId = deviceIdSchema.parse(req.params.deviceId);

    res.json(await blockDevice(db, req.staff!, deviceId));
  });

  router.put('/devices/:deviceId', ...canManage, async (req, res) => {
    const deviceId = deviceIdSchema.parse(req.params.deviceId);
    const body = updateDeviceBodySchema.parse(req.body);

    res.json(await updateDevice(db, req.staff!, deviceId, body));
  });

  return router;
}
