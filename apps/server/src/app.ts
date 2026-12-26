import { join, resolve } from 'node:path';

import express from 'express';

import { createApiRouter } from './api';
import type { Env } from './env';
import type { TDb } from './lib/db';
import { errorHandler, notFoundHandler } from './lib/errorHandler';
import { detectLanAddress, type TAddressDetector } from './lib/localAddress';
import { requestLogger } from './lib/requestLogger';

interface ICreateAppOptions {
  db: TDb;
  env: Env;
  version?: string;
  /** The setup code printed on the main computer, or null when setup is already finished. */
  setupCode?: string | null;
  /** This server's own id, as `/hello` tells it. */
  serverId: string;
  /** The fingerprint of this server's certificate key, which the pairing QR carries. */
  certFingerprint: string;
  /** Finds the Wi-Fi address. Tests pass their own. */
  detectAddress?: TAddressDetector;
  /** The clock the wrong-try limits use. Only tests pass one. */
  now?: () => number;
}

/** Builds the Express app without listening, so tests can start it on any port. */
export function createApp({
  db,
  env,
  version = '0.0.0',
  setupCode = null,
  serverId,
  certFingerprint,
  detectAddress = env.DETECT_LOCAL_ADDRESS
    ? detectLanAddress
    : async () => null,
  now,
}: ICreateAppOptions): express.Express {
  const app = express();

  // Only the listed proxies may say who the client is, so nobody can invent an address
  if (env.TRUST_PROXY.length > 0) app.set('trust proxy', env.TRUST_PROXY);

  app.use(requestLogger);
  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/api/v1',
    createApiRouter({
      db,
      env,
      version,
      setupCode,
      serverId,
      certFingerprint,
      detectAddress,
      now,
    }),
  );
  // A wrong /api path must answer with the JSON error, not the web page
  app.use('/api', notFoundHandler);

  // Menu pictures. A new upload gets a new file name, so a browser may keep a file for good.
  // No folder listing, and a missing file answers with the JSON 404 below.
  app.use(
    '/media',
    express.static(resolve(env.MEDIA_DIR), {
      index: false,
      dotfiles: 'ignore',
      immutable: true,
      maxAge: '30d',
      setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
    }),
    // A missing picture must be a 404, not the web page the catch-all below would send
    notFoundHandler,
  );

  if (env.WEB_DIST_DIR) {
    const webDir = resolve(env.WEB_DIST_DIR);

    app.use(express.static(webDir));
    app.get('/{*path}', (_req, res) =>
      res.sendFile(join(webDir, 'index.html')),
    );
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
