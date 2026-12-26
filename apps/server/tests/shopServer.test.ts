// The shop's https port: the pinned key, live updates on both ports and a clean stop.
import { createHash, X509Certificate } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import {
  Agent,
  createServer as createHttpsServer,
  request,
  type Server as HttpsServer,
} from 'node:https';
import { createConnection, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PeerCertificate } from 'node:tls';

import { SOCKET_EVENTS } from '@savora/shared';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  ensureCertificate,
  type IServerCertificate,
} from '../src/lib/certificate';
import type { TDb } from '../src/lib/db';
import { attachLiveUpdates } from '../src/lib/realtime';
import { createShutdown } from '../src/lib/shutdown';

let root: string;
let shop: IServerCertificate;
let stranger: IServerCertificate;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'savora-tls-'));
  shop = await ensureCertificate(join(root, 'shop'));
  stranger = await ensureCertificate(join(root, 'stranger'));
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

/** What a paired app does: accept only the key whose fingerprint came in the QR. */
function createPinnedAgent(fingerprint: string, presented: string): Agent {
  return new Agent({
    // Node checks the key only after the chain, so the certificate the server presents is trusted
    // here and the pin alone decides
    ca: presented,
    // A resumed session would skip the check
    maxCachedSessions: 0,
    checkServerIdentity: (_host: string, peer: PeerCertificate) => {
      const spki = new X509Certificate(peer.raw).publicKey.export({
        type: 'spki',
        format: 'der',
      });
      const seen = createHash('sha256').update(spki).digest('hex');

      return seen === fingerprint ? undefined : new Error('pin mismatch');
    },
  });
}

async function listen(server: HttpsServer): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return (server.address() as AddressInfo).port;
}

/** Resolves with the answer's status, or rejects with the TLS error. */
function call(port: number, agent: Agent, path: string, upgrade = false) {
  return new Promise<number>((resolve, reject) => {
    const req = request({
      host: '127.0.0.1',
      port,
      path,
      agent,
      headers: upgrade
        ? {
            Connection: 'Upgrade',
            Upgrade: 'websocket',
            'Sec-WebSocket-Version': '13',
            'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
          }
        : {},
    });

    req.on('response', (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('upgrade', (res, socket) => {
      socket.destroy();
      resolve(res.statusCode ?? 0);
    });
    req.on('error', reject);
    req.end();
  });
}

describe('the pinned key', () => {
  it('connects to the shop server and refuses another key, for http and the socket', async () => {
    const servers = [shop, stranger].map((certificate) => {
      const server = createHttpsServer(
        { key: certificate.key, cert: certificate.cert },
        (_req, res) => res.end('ok'),
      );
      const io = new Server();
      io.attach(server);

      return { server, io };
    });
    const [real, fake] = await Promise.all(
      servers.map(({ server }) => listen(server)),
    );
    const path = '/socket.io/?EIO=4&transport=websocket';

    try {
      await expect(
        call(real!, createPinnedAgent(shop.fingerprint, shop.cert), '/'),
      ).resolves.toBe(200);
      await expect(
        call(real!, createPinnedAgent(shop.fingerprint, shop.cert), path, true),
      ).resolves.toBe(101);
      await expect(
        call(fake!, createPinnedAgent(shop.fingerprint, stranger.cert), '/'),
      ).rejects.toThrow('pin mismatch');
      await expect(
        call(
          fake!,
          createPinnedAgent(shop.fingerprint, stranger.cert),
          path,
          true,
        ),
      ).rejects.toThrow('pin mismatch');
    } finally {
      await Promise.all(servers.map(({ io }) => io.close()));
    }
  });
});

describe('a connection that never finishes its handshake', () => {
  it('is dropped, so a stop is not held up', async () => {
    const shopServer = createHttpsServer({
      key: shop.key,
      cert: shop.cert,
      handshakeTimeout: 200,
    });
    const port = await listen(shopServer);
    const stalled = createConnection(port, '127.0.0.1');
    await new Promise((resolve) => stalled.once('connect', resolve));

    const started = Date.now();
    await new Promise<void>((resolve) => shopServer.close(() => resolve()));

    expect(Date.now() - started).toBeLessThan(3_000);
    stalled.destroy();
  });
});

describe('live updates on both ports', () => {
  it('reaches a device on either one, and a stop closes both at once', async () => {
    const httpServer = createServer();
    const shopServer = createHttpsServer(
      { key: shop.key, cert: shop.cert },
      (_req, res) => res.end('ok'),
    );
    const io = new Server(httpServer);
    attachLiveUpdates(io, shopServer);

    await new Promise<void>((resolve) =>
      httpServer.listen(0, '127.0.0.1', resolve),
    );
    const plainPort = (httpServer.address() as AddressInfo).port;
    const shopPort = await listen(shopServer);
    const clients: Socket[] = [
      connect(`http://127.0.0.1:${plainPort}`, { transports: ['websocket'] }),
      connect(`https://127.0.0.1:${shopPort}`, {
        transports: ['websocket'],
        ca: shop.cert,
      }),
    ];
    const received = clients.map(
      (client) =>
        new Promise((resolve) => client.once(SOCKET_EVENTS.event, resolve)),
    );

    await Promise.all(
      clients.map(
        (client) =>
          new Promise<void>((resolve, reject) => {
            client.once('connect', resolve);
            client.once('connect_error', reject);
          }),
      ),
    );
    io.emit(SOCKET_EVENTS.event, { n: 1 });
    await expect(Promise.all(received)).resolves.toHaveLength(2);

    const exit = vi.fn();
    const started = Date.now();
    await createShutdown({
      httpServer,
      otherServers: [shopServer],
      io,
      db: { $disconnect: async () => {} } as unknown as TDb,
      exit,
    })();

    expect(exit).toHaveBeenCalledWith(0);
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(shopServer.listening).toBe(false);
    clients.forEach((client) => client.close());
  });
});
