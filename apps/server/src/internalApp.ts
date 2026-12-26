import type { Server as HttpServer } from 'node:http';

import express from 'express';

import type { TDb } from './lib/db';
import { errorHandler, notFoundHandler } from './lib/errorHandler';
import { listenWithRetry } from './lib/listen';
import type { IShopServer } from './modules/devices/devices.service';
import { createHealthRouter } from './modules/health/health.routes';
import { createSetupLocalRouter } from './modules/setup/setupLocal.routes';

/**
 * What the internal port `127.0.0.1:3002` answers (decision 147). It is its own app because a
 * request through the tunnel also arrives from 127.0.0.1, so the address alone cannot tell the two
 * apart. The tunnel never forwards to this port. The updater's routes join it later.
 */
export function createInternalApp({
  db,
  version,
  setupCode,
  server,
}: {
  db: TDb;
  version: string;
  setupCode: string | null;
  server: IShopServer;
}): express.Express {
  const app = express();

  app.use('/api/v1', createHealthRouter(db, version));
  app.use('/api/v1', createSetupLocalRouter(db, setupCode, server));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

/** This computer only: nothing from the network or the tunnel reaches it. */
const INTERNAL_HOST = '127.0.0.1';

/** The shop works without this port, so a taken one is tried again. */
export function listenInternal(
  server: HttpServer,
  port: number,
  retryMs?: number,
): void {
  listenWithRetry(server, {
    port,
    host: INTERNAL_HOST,
    name: 'internal port',
    retryMs,
  });
}
