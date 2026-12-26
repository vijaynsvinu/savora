import type { Server } from 'node:net';

import { logger } from './logger';

const RETRY_MS = 10_000;

interface IListenOptions {
  port: number;
  host: string;
  /** What the port is for, for the log. */
  name: string;
  retryMs?: number;
}

/**
 * Listens on a port the server can run without. One that is taken is reported and tried again, as
 * the other program may only be holding it for a moment.
 */
export function listenWithRetry(
  server: Server,
  { port, host, name, retryMs = RETRY_MS }: IListenOptions,
): void {
  let retry: ReturnType<typeof setTimeout> | undefined;

  server.on('error', (error) => {
    logger.error(`The ${name} ${port} could not be used.`, error);

    // An error on a port that is already open needs no new attempt
    if (server.listening) return;

    clearTimeout(retry);
    retry = setTimeout(() => server.listen(port, host), retryMs);
    retry.unref();
  });
  // A shutdown must not be followed by the port opening again
  server.on('close', () => clearTimeout(retry));
  server.listen(port, host);
}
