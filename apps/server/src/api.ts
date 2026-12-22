import { Router } from 'express';

import type { Env } from './env';
import type { TDb } from './lib/db';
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

  router.use(createHealthRouter(db, version));
  router.use(createAuthRouter(db, env.JWT_SECRET));
  router.use(createDevicesRouter(db, env.JWT_SECRET));
  router.use(createSettingsRouter(db, env.JWT_SECRET));
  router.use(createBusinessRouter(db, env.JWT_SECRET));

  return router;
}
