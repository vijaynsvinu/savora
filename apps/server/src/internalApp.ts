import type { Server as HttpServer } from 'node:http';

import express from 'express';

import type { TDb } from './lib/db';
import { errorHandler, notFoundHandler } from './lib/errorHandler';
import { logger } from './lib/logger';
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

/** This computer only: nothing from the network or the tunnel reaches it. */
const INTERNAL_HOST = '127.0.0.1';
const RETRY_MS = 10_000;

/**
 * Listens on the internal port. The shop works without it, so a port that is taken is reported and
 * tried again, as the other program may only be holding it for a moment.
 */
export function listenInternal(
  server: HttpServer,
  port: number,
  retryMs: number = RETRY_MS,
): void {
  let retry: ReturnType<typeof setTimeout> | undefined;

  server.on('error', (error) => {
    logger.error(`The internal port ${port} could not be used.`, error);

    // An error on a port that is already open needs no new attempt
    if (server.listening) return;

    clearTimeout(retry);
    retry = setTimeout(() => server.listen(port, INTERNAL_HOST), retryMs);
    retry.unref();
  });
  // A shutdown must not be followed by the port opening again
  server.on('close', () => clearTimeout(retry));
  server.listen(port, INTERNAL_HOST);
}
