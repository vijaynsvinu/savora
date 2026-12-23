import { Router } from 'express';

import type { Env } from './env';
import { createAuthenticateStaff, type IRouteAuth } from './lib/auth';
import type { TDb } from './lib/db';
import { createRequireDevice } from './lib/deviceAuth';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createBusinessRouter } from './modules/business/business.routes';
import { createDevicesRouter } from './modules/devices/devices.routes';
import { createHealthRouter } from './modules/health/health.routes';
import { createSettingsRouter } from './modules/settings/settings.routes';

interface IApiOptions {
  db: TDb;
  env: Env;
  version: string;
}

/** Everything under /api/v1. A new module adds its router here, in one line. */
export function createApiRouter({ db, env, version }: IApiOptions): Router {
  const router = Router();
  // Built once here and handed to every router, so all of them check sign-ins the same way
  const auth: IRouteAuth = {
    requireStaff: createAuthenticateStaff(db, env.JWT_SECRET),
    requireDevice: createRequireDevice(db),
    requireDeviceEvenIfPending: createRequireDevice(db, { allowPending: true }),
  };

  router.use(createHealthRouter(db, version));
  router.use(createAuthRouter(db, env.JWT_SECRET, auth));
  router.use(createDevicesRouter(db, auth));
  router.use(createSettingsRouter(db, auth));
  router.use(createBusinessRouter(db, auth));

  return router;
}
