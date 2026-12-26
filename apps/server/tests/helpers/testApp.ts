import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { TApiErrorBody } from '@savora/shared';
import type { Express } from 'express';

import { createApp } from '../../src/app';
import type { Env } from '../../src/env';
import type { TDb } from '../../src/lib/db';

export const testEnv: Env = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: 0,
  INTERNAL_PORT: 3002,
  HTTPS_HOST: '127.0.0.1',
  HTTPS_PORT: 3443,
  CERT_DIR: './unused-cert',
  DETECT_LOCAL_ADDRESS: false,
  ANNOUNCE_LOCAL_NAME: false,
  DATABASE_URL: 'file:./unused.db',
  JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
  TRUST_PROXY: [],
  MEDIA_DIR: './unused-media',
  WEB_DIST_DIR: undefined,
  CORS_ORIGINS: [],
};

export interface ITestServer {
  baseUrl: string;
  httpServer: Server;
  close: () => Promise<void>;
}

/** Starts an app on a free port, so a test can call it with `fetch`. */
export async function startTestServer(app: Express): Promise<ITestServer> {
  const httpServer = createServer(app);

  await new Promise<void>((resolve) =>
    httpServer.listen(0, '127.0.0.1', resolve),
  );

  const { port } = httpServer.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    httpServer,
    close: () =>
      new Promise<void>((resolve) => {
        httpServer.closeAllConnections();
        httpServer.close(() => resolve());
      }),
  };
}

/** The setup code the test apps accept, for the first-run setup routes. */
export const TEST_SETUP_CODE = 'SETUP234';

export const TEST_SERVER_ID = '0193f000-0000-7000-8000-000000000001';

export const TEST_FINGERPRINT = 'ab'.repeat(32);

export function createTestApp(
  db: TDb,
  setupCode: string | null = null,
  options: {
    now?: () => number;
    env?: Partial<Env>;
    /** The Wi-Fi address this computer would find. None by default. */
    lanAddress?: () => string | null;
  } = {},
): Express {
  return createApp({
    db,
    env: { ...testEnv, ...options.env },
    version: 'test',
    setupCode,
    serverId: TEST_SERVER_ID,
    certFingerprint: TEST_FINGERPRINT,
    detectAddress: async () => options.lanAddress?.() ?? null,
    now: options.now,
  });
}

/** Reads an error answer as the shared error body. */
export async function readErrorBody(
  response: Response,
): Promise<TApiErrorBody> {
  return (await response.json()) as TApiErrorBody;
}
