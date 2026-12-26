import type { Server as HttpServer } from 'node:http';

import type { Server as SocketServer } from 'socket.io';

import type { TDb } from './db';
import { logger } from './logger';

interface IShutdownOptions {
  httpServer: HttpServer;
  /** The other ports: the shop's https one and the internal one. */
  otherServers?: HttpServer[];
  io: SocketServer;
  db: TDb;
  /** Runs first: stops timers and jobs, so none of them touches the database as it closes. */
  beforeClose?: () => Promise<void>;
  timeoutMs?: number;
  exit?: (code: number) => void;
}

/**
 * Returns the function to run on SIGTERM or Ctrl+C. After an error nothing caught it is called with
 * exit code 1. It stops taking new requests, lets running ones
 * finish, closes the live connections and the database, then exits. A timer forces the exit if
 * something hangs.
 */
export function createShutdown({
  httpServer,
  otherServers = [],
  io,
  db,
  beforeClose,
  timeoutMs = 10_000,
  exit = (code) => process.exit(code),
}: IShutdownOptions): (exitCode?: number) => Promise<void> {
  let isShuttingDown = false;
  // The worst code asked for, so a crash during a normal stop is not reported as a clean stop
  let wantedCode = 0;

  return async (exitCode = 0) => {
    wantedCode = Math.max(wantedCode, exitCode);

    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info('Shutting down...');

    const forceTimer = setTimeout(() => {
      logger.error('Shutdown took too long, exiting now.');
      exit(1);
    }, timeoutMs);
    forceTimer.unref();

    try {
      await beforeClose?.();

      // io.close also closes the HTTP server and waits for running requests
      const closed = [
        new Promise<void>((resolve) => io.close(() => resolve())),
        // A server that never started listening answers with an error, which is fine here
        ...otherServers.map(
          (server) =>
            new Promise<void>((resolve) => server.close(() => resolve())),
        ),
      ];

      for (const server of [httpServer, ...otherServers]) {
        server.closeIdleConnections();
      }

      await Promise.all(closed);
      await db.$disconnect();
      clearTimeout(forceTimer);
      exit(wantedCode);
    } catch (error) {
      logger.error('Shutdown failed.', error);
      exit(1);
    }
  };
}
