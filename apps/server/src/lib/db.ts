import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { PrismaClient } from '../generated/prisma/client';
import { logger } from './logger';
import { SqliteAdapter } from './sqliteAdapter';

export type TDb = PrismaClient;

/** A query slower than this is logged, so a missing index shows up (decision 133). */
const SLOW_QUERY_MS = 50;

/** The file path inside a SQLite URL like `file:./data/savora.db`. */
function getFilePath(databaseUrl: string): string {
  return databaseUrl.replace(/^file:/, '');
}

/**
 * Opens the database and sets it up for one writer with many readers.
 * These PRAGMA lines and `sqliteAdapter.ts` are the only SQLite-specific code in the app.
 * Everything else goes through Prisma.
 */
export async function createDb(
  databaseUrl: string,
  slowQueryMs: number = SLOW_QUERY_MS,
): Promise<TDb> {
  mkdirSync(dirname(getFilePath(databaseUrl)), { recursive: true });

  const db = new PrismaClient({
    adapter: new SqliteAdapter(databaseUrl),
    log: [{ emit: 'event', level: 'query' }],
  });

  // Only the statement is logged, never its values, which can be phone numbers or password hashes
  db.$on('query', ({ duration, query }) => {
    if (duration > slowQueryMs) {
      logger.warn(
        `Slow query (${duration} ms, counting any wait for another change): ${query}`,
      );
    }
  });

  // WAL lets screens read while a bill is being saved, and it is kept in the file
  await db.$queryRawUnsafe('PRAGMA journal_mode = WAL');
  // Wait up to 5 seconds for the other writer, not fail at once
  await db.$queryRawUnsafe('PRAGMA busy_timeout = 5000');
  // Safe with WAL, and much faster than the default FULL
  await db.$queryRawUnsafe('PRAGMA synchronous = NORMAL');
  await db.$queryRawUnsafe('PRAGMA foreign_keys = ON');

  return db;
}
