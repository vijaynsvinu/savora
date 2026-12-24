import type { TDb } from '../../lib/db';
import { logger } from '../../lib/logger';
import { turnBackOnDueDishes } from './availability.service';

const ONE_MINUTE_MS = 60_000;

/**
 * Checks every minute for dishes whose off-time has passed and turns them back on. Nothing above a
 * timer can catch an error, so a failed check is logged here and the next minute tries again.
 * Returns a function that stops the job and waits for a check that is running.
 */
export function startAvailabilityJob(
  db: TDb,
  options: { intervalMs?: number; now?: () => Date } = {},
): () => Promise<void> {
  const now = options.now ?? (() => new Date());
  let running: Promise<void> | null = null;

  const check = async (): Promise<void> => {
    try {
      const count = await turnBackOnDueDishes(db, now());

      if (count > 0) logger.info(`${count} sold-out dish(es) are back on.`);
    } catch (error) {
      logger.error('The sold-out check failed. It will run again.', error);
    }
  };
  const tick = (): void => {
    // A slow check must not overlap the next one
    if (running) return;

    running = check().finally(() => {
      running = null;
    });
  };
  const timer = setInterval(tick, options.intervalMs ?? ONE_MINUTE_MS);

  // The timer alone must not keep the process alive after a shutdown
  timer.unref();

  return async () => {
    clearInterval(timer);
    await running;
  };
}
