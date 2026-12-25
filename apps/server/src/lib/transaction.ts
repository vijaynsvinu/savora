import type { Prisma } from '../generated/prisma/client';
import { clearCatalogueCache } from './catalogueCache';
import type { TDb } from './db';
import { logger } from './logger';

export type TTx = Prisma.TransactionClient;

const afterCommitCallbacks = new WeakMap<TTx, (() => void)[]>();

/**
 * Runs `work` in one database transaction. Callbacks added with `afterCommit` run only once it has
 * committed, so a device never hears about a change that was rolled back.
 */
export async function runInTransaction<T>(
  db: TDb,
  work: (tx: TTx) => Promise<T>,
  /** For a long job like an import. Prisma's own limit is 5 seconds. */
  timeoutMs?: number,
): Promise<T> {
  const callbacks: (() => void)[] = [];

  let result: T;

  try {
    result = await db.$transaction(
      async (tx) => {
        afterCommitCallbacks.set(tx, callbacks);

        return work(tx);
      },
      timeoutMs ? { timeout: timeoutMs, maxWait: timeoutMs } : undefined,
    );
  } catch (error) {
    // Reads share the connection, so a catalogue built meanwhile may hold rows now rolled back
    clearCatalogueCache();

    throw error;
  }

  for (const callback of callbacks) {
    // The data is already saved, so a failing callback must not turn this into an error answer
    try {
      callback();
    } catch (error) {
      logger.error('An after-commit callback failed.', error);
    }
  }

  return result;
}

/** Queues `callback` for after the commit. Outside a `runInTransaction`, the write is already saved, so it runs at once. */
export function afterCommit(tx: TTx, callback: () => void): void {
  const callbacks = afterCommitCallbacks.get(tx);

  if (callbacks) callbacks.push(callback);
  else callback();
}
