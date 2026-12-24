import { createServer } from 'node:http';

import { Server } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';

import type { TDb } from '../src/lib/db';
import { createShutdown } from '../src/lib/shutdown';

async function startServers() {
  const httpServer = createServer();
  const io = new Server(httpServer);

  await new Promise<void>((resolve) =>
    httpServer.listen(0, '127.0.0.1', resolve),
  );

  return { httpServer, io };
}

describe('createShutdown', () => {
  it('stops the server, closes the database and exits with 0', async () => {
    const { httpServer, io } = await startServers();
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();
    const shutdown = createShutdown({
      httpServer,
      io,
      db: { $disconnect: disconnect } as unknown as TDb,
      exit,
    });

    await shutdown();

    expect(httpServer.listening).toBe(false);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('stops what must stop first (the jobs), then closes the database', async () => {
    const { httpServer, io } = await startServers();
    const order: string[] = [];
    const disconnect = vi.fn().mockImplementation(async () => {
      order.push('database');
    });
    const shutdown = createShutdown({
      httpServer,
      io,
      db: { $disconnect: disconnect } as unknown as TDb,
      beforeClose: async () => {
        order.push('jobs');
      },
      exit: vi.fn(),
    });

    await shutdown();

    expect(order).toEqual(['jobs', 'database']);
  });

  it('exits with the code it is given, after closing everything', async () => {
    const { httpServer, io } = await startServers();
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();
    const shutdown = createShutdown({
      httpServer,
      io,
      db: { $disconnect: disconnect } as unknown as TDb,
      exit,
    });

    await shutdown(1);

    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('keeps the worst exit code when a crash comes during a normal stop', async () => {
    const { httpServer, io } = await startServers();
    const exit = vi.fn();
    const shutdown = createShutdown({
      httpServer,
      io,
      db: {
        $disconnect: vi.fn().mockResolvedValue(undefined),
      } as unknown as TDb,
      exit,
    });

    await Promise.all([shutdown(), shutdown(1)]);

    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('runs only once when the signal comes twice', async () => {
    const { httpServer, io } = await startServers();
    const disconnect = vi.fn().mockResolvedValue(undefined);
    const shutdown = createShutdown({
      httpServer,
      io,
      db: { $disconnect: disconnect } as unknown as TDb,
      exit: vi.fn(),
    });

    await Promise.all([shutdown(), shutdown()]);

    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('exits with 1 when closing the database fails', async () => {
    const { httpServer, io } = await startServers();
    const exit = vi.fn();
    const shutdown = createShutdown({
      httpServer,
      io,
      db: {
        $disconnect: vi.fn().mockRejectedValue(new Error('locked')),
      } as unknown as TDb,
      exit,
    });

    await shutdown();

    expect(exit).toHaveBeenCalledWith(1);
  });
});
