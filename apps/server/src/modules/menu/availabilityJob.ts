import type { TDb } from '../../lib/db';
import { logger } from '../../lib/logger';
import { turnBackOnDueDishes } from './availability.service';

const ONE_MINUTE_MS = 60_000;

/**
 * Checks every minute for dishes whose off-time has passed and turns them back on. Nothing above a
 * timer can catch an error, so a failed check is logged here and the next minute tries again.
 * Returns a function that stops the job.
 */
export function startAvailabilityJob(
  db: TDb,
  options: { intervalMs?: number; now?: () => Date } = {},
): () => void {
  const now = options.now ?? (() => new Date());
  let running = false;

  const tick = async (): Promise<void> => {
    // A slow check must not overlap the next one
    if (running) return;

    running = true;

    try {
      const count = await turnBackOnDueDishes(db, now());

      if (count > 0) logger.info(`${count} sold-out dish(es) are back on.`);
    } catch (error) {
      logger.error('The sold-out check failed. It will run again.', error);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(
    () => void tick(),
    options.intervalMs ?? ONE_MINUTE_MS,
  );

  // The timer alone must not keep the process alive after a shutdown
  timer.unref();

  return () => clearInterval(timer);
}
