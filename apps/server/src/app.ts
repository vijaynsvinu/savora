import { join, resolve } from 'node:path';

import express from 'express';

import { createApiRouter } from './api';
import type { Env } from './env';
import type { TDb } from './lib/db';
import { errorHandler, notFoundHandler } from './lib/errorHandler';
import { requestLogger } from './lib/requestLogger';

interface ICreateAppOptions {
  db: TDb;
  env: Env;
  version?: string;
}

/** Builds the Express app without listening, so tests can start it on any port. */
export function createApp({
  db,
  env,
  version = '0.0.0',
}: ICreateAppOptions): express.Express {
  const app = express();

  app.use(requestLogger);
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/v1', createApiRouter({ db, env, version }));
  // A wrong /api path must answer with the JSON error, not the web page
  app.use('/api', notFoundHandler);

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
