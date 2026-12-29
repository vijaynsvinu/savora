import {
  approveDeviceBodySchema,
  focusExitBodySchema,
  joinDeviceBodySchema,
  updateDeviceBodySchema,
} from '@savora/shared';
import { Router, type Request } from 'express';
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
  exitFocusMode,
  getOwnDevice,
  listDevices,
  makePairingCode,
  requestJoin,
  updateDevice,
  type IShopServer,
} from './devices.service';

const deviceIdSchema = z.uuid();

export function createDevicesRouter(
  db: TDb,
  { requireStaff, requireDevice, requireDeviceEvenIfPending }: IRouteAuth,
  limits: IRateLimits,
  server: IShopServer,
): Router {
  const router = Router();
  const canManage = [requireStaff, requirePermission('device.manage')];

  // Where the request came to: one of the ways to find the Wi-Fi address
  const getOrigin = (req: Request) =>
    `${req.protocol}://${req.get('host') ?? ''}`;

  router.post('/devices/pairing-code', ...canManage, async (req, res) => {
    const staff = getSignedInStaff(req);

    res.status(201).json(
      await makePairingCode(db, server, {
        staffId: staff.staffId,
        branchId: staff.branchId,
        requestOrigin: getOrigin(req),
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

    res.json(
      await getOwnDevice(
        db,
        server,
        device.branchId,
        device.id,
        getOrigin(req),
      ),
    );
  });

  // No sign-in: nobody may be signed in on a token screen. The manager's PIN is the permission
  router.post('/devices/focus-exit', requireDevice, async (req, res) => {
    const body = focusExitBodySchema.parse(req.body);

    await exitFocusMode(db, getRequestDevice(req), body);
    res.status(204).end();
  });

  router.get('/devices', ...canManage, async (req, res) => {
    res.json(await listDevices(db, getSignedInStaff(req).branchId));
  });

  // The approver sets the kind; what the device asked for when it joined is only a suggestion
  router.post('/devices/:deviceId/approve', ...canManage, async (req, res) => {
    const deviceId = deviceIdSchema.parse(req.params.deviceId);
    const body = approveDeviceBodySchema.parse(req.body);

    res.json(await approveDevice(db, getSignedInStaff(req), deviceId, body));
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
