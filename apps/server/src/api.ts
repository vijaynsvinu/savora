import { Router } from 'express';

import type { TDb } from './lib/db';
import { createHealthRouter } from './modules/health/health.routes';

/** Everything under /api/v1. A new module adds its router here, in one line. */
export function createApiRouter(db: TDb, version: string): Router {
  const router = Router();

  router.use(createHealthRouter(db, version));

  return router;
}
