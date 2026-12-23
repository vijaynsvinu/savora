import { logger } from './logger';

interface IProcessGuardsOptions {
  /** Stops the server cleanly, then exits with the given code. */
  shutdown: (exitCode: number) => Promise<void>;
  /** The process to guard. Tests pass their own. */
  target?: Pick<NodeJS.Process, 'on'>;
}

/**
 * The last safety net, for what no layer above caught (a promise nobody waited for, a timer or a
 * socket handler). Without it Node stops the whole server on one stray rejected promise, in the
 * middle of service.
 *
 * - A rejected promise is logged and the server carries on: the request or message that started it
 *   has no answer, but the data is safe and every other screen keeps working.
 * - An uncaught exception means the program is in an unknown state, so it is logged and the server
 *   stops cleanly with code 1. Docker restarts it (`restart: unless-stopped`).
 */
export function installProcessGuards({
  shutdown,
  target = process,
}: IProcessGuardsOptions): void {
  target.on('unhandledRejection', (reason: unknown) => {
    logger.error('A promise failed and nothing caught it.', reason);
  });

  target.on('uncaughtException', (error: unknown) => {
    // Stopping must not depend on the log working (a closed console can throw)
    try {
      logger.error('An error nothing caught. Stopping the server.', error);
    } finally {
      void shutdown(1);
    }
  });
}
