// Checks the settings, opens the database, starts Express with Socket.IO attached,
// and stops cleanly on SIGTERM or Ctrl+C. Modules are added in api.ts.
import { createServer } from 'node:http';

import { Server } from 'socket.io';

import { createApp } from './app';
import { loadEnv } from './env';
import { createInternalApp } from './internalApp';
import { createDb } from './lib/db';
import { createSocketAuthenticator } from './lib/deviceAuth';
import { setEventEmitter } from './lib/events';
import { logger } from './lib/logger';
import { ensureOwnerPermissions } from './lib/ownerPermissions';
import { installProcessGuards } from './lib/processGuards';
import { registerRealtime, setDeviceDisconnecter } from './lib/realtime';
import { ensureServerId } from './lib/serverId';
import { createShutdown } from './lib/shutdown';
import { startAvailabilityJob } from './modules/menu/availabilityJob';
import { isSetupDone } from './modules/setup/setup.service';
import { newSetupCode } from './modules/setup/setupCode';

const env = loadEnv();
const db = await createDb(env.DATABASE_URL);
// A version that adds a permission gives it to the Owner of a restaurant that is already set up
await ensureOwnerPermissions(db);
const serverId = await ensureServerId(db);
const version = process.env.APP_VERSION ?? '0.0.0';
// A restaurant that is not set up yet gets a setup code, so only the person at this computer can
// run first-run setup. It changes every time the server starts.
const setupCode = (await isSetupDone(db)) ? null : newSetupCode();
const app = createApp({
  db,
  env,
  version,
  setupCode,
  serverId,
});

const httpServer = createServer(app);
const internalServer = createServer(createInternalApp(db, version));
const io = new Server(httpServer, { cors: { origin: env.CORS_ORIGINS } });

const realtime = registerRealtime({
  io,
  db,
  authenticate: createSocketAuthenticator(db),
});

setEventEmitter(realtime.emitToBranch);
setDeviceDisconnecter(realtime.disconnectDevice);

// Set below, once the job is started; shutdown stops it first
let stopAvailabilityJob: () => Promise<void> = async () => {};
const shutdown = createShutdown({
  httpServer,
  otherServers: [internalServer],
  io,
  db,
  beforeClose: async () => {
    realtime.stop();
    await stopAvailabilityJob();
  },
});

// SIGTERM and Ctrl+C are a normal stop, so they must not pass the signal name as an exit code
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
installProcessGuards({ shutdown });
// Dishes that were sold out for an hour or the day come back by themselves
stopAvailabilityJob = startAvailabilityJob(db);

// The shop works without it, so a busy port is reported and the server carries on
internalServer.on('error', (error) =>
  logger.error(
    `The internal port ${env.INTERNAL_PORT} could not be used.`,
    error,
  ),
);
internalServer.listen(env.INTERNAL_PORT, '127.0.0.1');

httpServer.listen(env.PORT, env.HOST, () => {
  logger.info(`Savora server on http://${env.HOST}:${env.PORT}`);

  if (setupCode) {
    logger.info(
      `First-run setup is open. Setup code: ${setupCode} (type it on the setup screen).`,
    );
  }
});
