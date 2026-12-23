import { joinDeviceBodySchema, updateDeviceBodySchema } from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { getRequestDevice } from '../../lib/deviceAuth';
import { requirePermission } from '../../lib/permissions';
import {
  getClientAddress,
  runWithTries,
  type IRateLimits,
} from '../../lib/rateLimit';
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

export function createDevicesRouter(
  db: TDb,
  { requireStaff, requireDeviceEvenIfPending }: IRouteAuth,
  limits: IRateLimits,
): Router {
  const router = Router();
  const canManage = [requireStaff, requirePermission('device.manage')];

  router.post('/devices/pairing-code', ...canManage, async (req, res) => {
    const staff = getSignedInStaff(req);

    res.status(201).json(
      await makePairingCode(db, {
        staffId: staff.staffId,
        branchId: staff.branchId,
        requestOrigin: `${req.protocol}://${req.get('host') ?? ''}`,
      }),
    );
  });

  // Needs a code instead of a sign-in: the code is the proof that the owner allowed it. A wrong code
  // counts against the sender's address, so codes cannot be guessed by trying again and again.
  router.post('/devices/join', async (req, res) => {
    const body = joinDeviceBodySchema.parse(req.body);

    res
      .status(201)
      .json(
        await runWithTries(
          [[limits.joinByAddress, getClientAddress(req)]],
          () => requestJoin(db, body),
        ),
      );
  });

  // A device that is still waiting may ask who it is, so it can see when it is approved
  router.get('/devices/me', requireDeviceEvenIfPending, async (req, res) => {
    const device = getRequestDevice(req);

    res.json(await getDevice(db, device.branchId, device.id));
  });

  router.get('/devices', ...canManage, async (req, res) => {
    res.json(await listDevices(db, getSignedInStaff(req).branchId));
  });

  router.post('/devices/:deviceId/approve', ...canManage, async (req, res) => {
    const deviceId = deviceIdSchema.parse(req.params.deviceId);

    res.json(await approveDevice(db, getSignedInStaff(req), deviceId));
  });

  router.post('/devices/:deviceId/block', ...canManage, async (req, res) => {
    const deviceId = deviceIdSchema.parse(req.params.deviceId);

    res.json(await blockDevice(db, getSignedInStaff(req), deviceId));
  });

  router.put('/devices/:deviceId', ...canManage, async (req, res) => {
    const deviceId = deviceIdSchema.parse(req.params.deviceId);
    const body = updateDeviceBodySchema.parse(req.body);

    res.json(await updateDevice(db, getSignedInStaff(req), deviceId, body));
  });

  return router;
}
