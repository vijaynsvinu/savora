import type { Server as HttpServer } from 'node:http';

import type { Server as SocketServer } from 'socket.io';

import type { TDb } from './db';
import { logger } from './logger';

interface IShutdownOptions {
  httpServer: HttpServer;
  io: SocketServer;
  db: TDb;
  timeoutMs?: number;
  exit?: (code: number) => void;
}

/**
 * Returns the function to run on SIGTERM or Ctrl+C (or, with exit code 1, after an error nothing caught). It stops taking new requests, lets running ones
 * finish, closes the live connections and the database, then exits. A timer forces the exit if
 * something hangs.
 */
export function createShutdown({
  httpServer,
  io,
  db,
  timeoutMs = 10_000,
  exit = (code) => process.exit(code),
}: IShutdownOptions): (exitCode?: number) => Promise<void> {
  let isShuttingDown = false;

  return async (exitCode = 0) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info('Shutting down...');

    const forceTimer = setTimeout(() => {
      logger.error('Shutdown took too long, exiting now.');
      exit(1);
    }, timeoutMs);
    forceTimer.unref();

    try {
      // io.close also closes the HTTP server and waits for running requests
      const closed = new Promise<void>((resolve) => io.close(() => resolve()));

      httpServer.closeIdleConnections();
      await closed;
      await db.$disconnect();
      clearTimeout(forceTimer);
      exit(exitCode);
    } catch (error) {
      logger.error('Shutdown failed.', error);
      exit(1);
    }
  };
}
