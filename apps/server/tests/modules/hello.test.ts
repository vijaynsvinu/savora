import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { IHello } from '@savora/shared';
import { Server } from 'socket.io';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createInternalApp, listenInternal } from '../../src/internalApp';
import type { TDb } from '../../src/lib/db';
import { ensureServerId } from '../../src/lib/serverId';
import { createShutdown } from '../../src/lib/shutdown';
import {
  createTestApp,
  startTestServer,
  TEST_SERVER_ID,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let internal: ITestServer;

beforeAll(async () => {
  testDb = await createTestDb();
  internal = await startTestServer(
    createInternalApp({
      db: testDb.db,
      version: 'test',
      setupCode: null,
      server: {
        serverId: TEST_SERVER_ID,
        certFingerprint: 'ab'.repeat(32),
        httpsPort: 3443,
        detectAddress: async () => null,
      },
    }),
  );
});

afterAll(async () => {
  await internal.close();
  await testDb.cleanup();
});

describe('the server id', () => {
  it('is made once and stays the same after a restart', async () => {
    const first = await ensureServerId(testDb.db);

    expect(await ensureServerId(testDb.db)).toBe(first);
    expect(await testDb.db.setting.count({ where: { key: 'server.id' } })).toBe(
      1,
    );
  });
});

describe('GET /hello', () => {
  it('says who the server is, with no sign-in and no database', async () => {
    // A database that fails at any use
    const broken = new Proxy({} as TDb, {
      get: () => {
        throw new Error('the database was used');
      },
    });
    const server = await startTestServer(createTestApp(broken));

    const response = await fetch(`${server.baseUrl}/api/v1/hello`);
    const hello = (await response.json()) as IHello;

    await server.close();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(hello).toEqual({
      serverId: TEST_SERVER_ID,
      version: 'test',
      minAppVersion: '0.0.0',
      features: [],
      maintenance: false,
    });
  });
});

describe('the internal port', () => {
  it('answers the health check', async () => {
    const response = await fetch(`${internal.baseUrl}/api/v1/health`);

    expect(response.status).toBe(200);
  });

  it('has none of the normal routes', async () => {
    for (const path of ['/api/v1/hello', '/api/v1/devices/me', '/']) {
      expect((await fetch(`${internal.baseUrl}${path}`)).status).toBe(404);
    }
  });

  it('listens on this computer only, and tries again when the port is taken', async () => {
    const holder = createServer();

    await new Promise<void>((resolve) =>
      holder.listen(0, '127.0.0.1', resolve),
    );

    const { port } = holder.address() as AddressInfo;
    const server = createServer();
    const listening = new Promise<void>((resolve) =>
      server.on('listening', resolve),
    );

    listenInternal(server, port, 20);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(server.listening).toBe(false);

    await new Promise<void>((resolve) => holder.close(() => resolve()));
    await listening;

    expect((server.address() as AddressInfo).address).toBe('127.0.0.1');
    server.close();
  });

  it('is not opened again after it was closed while waiting to retry', async () => {
    const holder = createServer();

    await new Promise<void>((resolve) =>
      holder.listen(0, '127.0.0.1', resolve),
    );

    const { port } = holder.address() as AddressInfo;
    const server = createServer();
    const refused = new Promise((resolve) => server.once('error', resolve));

    listenInternal(server, port, 30);
    await refused;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await new Promise<void>((resolve) => holder.close(() => resolve()));
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(server.listening).toBe(false);
  });

  it('keeps listening after an error on an open port', async () => {
    const server = createServer();
    const listening = new Promise<void>((resolve) =>
      server.on('listening', resolve),
    );

    listenInternal(server, 0, 10);
    await listening;
    server.emit('error', new Error('too many open files'));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(server.listening).toBe(true);
    server.close();
  });

  it('is closed by a shutdown with the main server', async () => {
    const httpServer = createServer();
    const internalServer = createServer();
    const io = new Server(httpServer);

    for (const server of [httpServer, internalServer]) {
      await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
      );
    }

    await createShutdown({
      httpServer,
      otherServers: [internalServer],
      io,
      db: { $disconnect: async () => {} } as unknown as TDb,
      exit: vi.fn(),
    })();

    expect(httpServer.listening).toBe(false);
    expect(internalServer.listening).toBe(false);
  });
});
