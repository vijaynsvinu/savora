// Minimal starting point: checks the settings, starts Express with Socket.IO attached,
// answers /api/v1/health and serves the built web app when WEB_DIST_DIR is set.
// Database access (Prisma), modules and live events are added later.
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';

import express from 'express';
import { Server } from 'socket.io';

import { loadEnv } from './env';

const env = loadEnv();
const app = express();

app.get('/api/v1/health', (_req, res) => {
  res.json({ status: 'ok', version: process.env.APP_VERSION ?? '0.0.0' });
});

if (env.WEB_DIST_DIR) {
  const webDir = resolve(env.WEB_DIST_DIR);
  app.use(express.static(webDir));
  app.get('/{*path}', (_req, res) => res.sendFile(join(webDir, 'index.html')));
}

const httpServer = createServer(app);
new Server(httpServer, { cors: { origin: env.CORS_ORIGINS } });

httpServer.listen(env.PORT, env.HOST, () => {
  console.info(`Savora server on http://${env.HOST}:${env.PORT}`);
});
