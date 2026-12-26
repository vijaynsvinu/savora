import express from 'express';

import type { TDb } from './lib/db';
import { errorHandler, notFoundHandler } from './lib/errorHandler';
import { createHealthRouter } from './modules/health/health.routes';

/**
 * What the internal port `127.0.0.1:3002` answers (decision 147). It is its own app because a
 * request through the tunnel also arrives from 127.0.0.1, so the address alone cannot tell the two
 * apart. The tunnel never forwards to this port. The updater's and setup's routes join it later.
 */
export function createInternalApp(db: TDb, version: string): express.Express {
  const app = express();

  app.use('/api/v1', createHealthRouter(db, version));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
