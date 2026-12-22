// Checks the settings, opens the database, starts Express with Socket.IO attached,
// and stops cleanly on SIGTERM or Ctrl+C. Modules are added in api.ts.
import { createServer } from 'node:http';

import { Server } from 'socket.io';

import { createApp } from './app';
import { loadEnv } from './env';
import { createDb } from './lib/db';
import { createDevSocketAuthenticator } from './lib/devSocketAuth';
import { setEventEmitter } from './lib/events';
import { logger } from './lib/logger';
import { registerRealtime } from './lib/realtime';
import { createShutdown } from './lib/shutdown';

const env = loadEnv();
const db = await createDb(env.DATABASE_URL);
const app = createApp({
  db,
  env,
  version: process.env.APP_VERSION ?? '0.0.0',
});

const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: env.CORS_ORIGINS } });

const realtime = registerRealtime({
  io,
  db,
  authenticate: createDevSocketAuthenticator(db, env.NODE_ENV),
});

setEventEmitter(realtime.emitToBranch);

const shutdown = createShutdown({ httpServer, io, db });

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

httpServer.listen(env.PORT, env.HOST, () => {
  logger.info(`Savora server on http://${env.HOST}:${env.PORT}`);
});
