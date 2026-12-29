// Checks the settings, opens the database, starts Express with Socket.IO attached,
// and stops cleanly on SIGTERM or Ctrl+C. Modules are added in api.ts.
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';

import { Server } from 'socket.io';

import { createApp } from './app';
import { loadEnv } from './env';
import { createInternalApp, listenInternal } from './internalApp';
import { ensureCertificate } from './lib/certificate';
import { createDb } from './lib/db';
import { createSocketAuthenticator } from './lib/deviceAuth';
import { setEventEmitter } from './lib/events';
import { listenWithRetry } from './lib/listen';
import { chooseAddressDetector, detectLanAddress } from './lib/localAddress';
import { startLocalName } from './lib/localName';
import { logger } from './lib/logger';
import { ensureOwnerPermissions } from './lib/ownerPermissions';
import { installProcessGuards } from './lib/processGuards';
import {
  attachLiveUpdates,
  registerRealtime,
  setDeviceDisconnecter,
  setStaffDisconnecter,
} from './lib/realtime';
import { ensureServerId } from './lib/serverId';
import { createShutdown } from './lib/shutdown';
import { getAnnouncedAddress } from './modules/devices/devices.service';
import { startAvailabilityJob } from './modules/menu/availabilityJob';
import { isSetupDone } from './modules/setup/setup.service';
import { newSetupCode } from './modules/setup/setupCode';

const env = loadEnv();
const db = await createDb(env.DATABASE_URL);
// A version that adds a permission gives it to the Owner of a restaurant that is already set up
await ensureOwnerPermissions(db);
const serverId = await ensureServerId(db);
// Made at the first start and kept. A damaged one stops the server here, with the reason
const certificate = await ensureCertificate(env.CERT_DIR);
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
  certFingerprint: certificate.fingerprint,
});

// Plain http for the tunnel on this computer, https for the shop's Wi-Fi: one app behind both
const httpServer = createServer(app);
const shopServer = createHttpsServer(
  {
    key: certificate.key,
    cert: certificate.cert,
    // A connection that never finishes its handshake must not hold up a stop, which waits 10 s
    handshakeTimeout: 5_000,
  },
  app,
);
const internalServer = createServer(
  createInternalApp({
    db,
    version,
    setupCode,
    server: {
      serverId,
      certFingerprint: certificate.fingerprint,
      httpsPort: env.HTTPS_PORT,
      detectAddress: chooseAddressDetector(env.DETECT_LOCAL_ADDRESS),
    },
  }),
);
const io = new Server(httpServer, { cors: { origin: env.CORS_ORIGINS } });
attachLiveUpdates(io, shopServer);

const realtime = registerRealtime({
  io,
  db,
  authenticate: createSocketAuthenticator(db, env.JWT_SECRET),
});

setEventEmitter(realtime.emitToBranch);
setDeviceDisconnecter(realtime.disconnectDevice);
setStaffDisconnecter(realtime.disconnectStaff);

// Set below, once the job is started; shutdown stops it first
let stopAvailabilityJob: () => Promise<void> = async () => {};
// Set once the https port is open
let stopLocalName: () => Promise<void> = async () => {};
const shutdown = createShutdown({
  httpServer,
  otherServers: [shopServer, internalServer],
  io,
  db,
  beforeClose: async () => {
    realtime.stop();
    await stopAvailabilityJob();
    await stopLocalName();
  },
});

// SIGTERM and Ctrl+C are a normal stop, so they must not pass the signal name as an exit code
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
installProcessGuards({ shutdown });
// Dishes that were sold out for an hour or the day come back by themselves
stopAvailabilityJob = startAvailabilityJob(db);

httpServer.listen(env.PORT, env.HOST, () => {
  logger.info(`Savora server on http://${env.HOST}:${env.PORT}`);
  // After the main port, so it can never take that one first
  listenInternal(internalServer, env.INTERNAL_PORT);
  // Retried like the internal port: a taken 3443 must not stop billing on the other one
  shopServer.once('listening', () => {
    logger.info(
      `Savora server for the shop on https://${env.HTTPS_HOST}:${env.HTTPS_PORT}`,
    );
    // Only now, so the name never leads to a port that isn't open
    if (env.ANNOUNCE_LOCAL_NAME && env.HTTPS_HOST !== '0.0.0.0') {
      logger.info(`savora.local is off: HTTPS_HOST is ${env.HTTPS_HOST}.`);
    }
    if (
      env.ANNOUNCE_LOCAL_NAME &&
      env.DETECT_LOCAL_ADDRESS &&
      env.HTTPS_HOST === '0.0.0.0'
    ) {
      stopLocalName = startLocalName({
        serverId,
        httpsPort: env.HTTPS_PORT,
        detectAddress: () => getAnnouncedAddress(db, detectLanAddress),
      });
    }
  });
  listenWithRetry(shopServer, {
    port: env.HTTPS_PORT,
    host: env.HTTPS_HOST,
    name: 'shop https port',
  });

  if (setupCode) {
    logger.info(
      `First-run setup is open. Setup code: ${setupCode} (type it on the setup screen).`,
    );
  }
});
