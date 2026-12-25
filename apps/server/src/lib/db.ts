import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

import { PrismaClient } from '../generated/prisma/client';
import { logger } from './logger';

export type TDb = PrismaClient;

/** How many values one statement may carry in the SQLite that better-sqlite3 brings. */
const MAX_BIND_VALUES = 32_766;

/** A query slower than this is logged, so a missing index shows up (decision 133). */
const SLOW_QUERY_MS = 50;

/**
 * Tells Prisma that limit. Left alone it takes SQLite to allow 999, the limit of very old versions,
 * and then fails to read more rows than that together with their sizes (a big menu).
 */
class SqliteAdapter extends PrismaBetterSqlite3 {
  override async connect() {
    const adapter = await super.connect();

    adapter.getConnectionInfo = () => ({
      maxBindValues: MAX_BIND_VALUES,
      supportsRelationJoins: false,
    });

    return adapter;
  }
}

/** The file path inside a SQLite URL like `file:./data/savora.db`. */
function getFilePath(databaseUrl: string): string {
  return databaseUrl.replace(/^file:/, '');
}

/**
 * Opens the database and sets it up for one writer with many readers.
 * These PRAGMA lines and `SqliteAdapter` above are the only SQLite-specific code in the app.
 * Everything else goes through Prisma.
 */
export async function createDb(
  databaseUrl: string,
  slowQueryMs: number = SLOW_QUERY_MS,
): Promise<TDb> {
  mkdirSync(dirname(getFilePath(databaseUrl)), { recursive: true });

  const db = new PrismaClient({
    adapter: new SqliteAdapter({ url: databaseUrl }),
    log: [{ emit: 'event', level: 'query' }],
  });

  // Only the statement is logged, never its values, which can be phone numbers or password hashes
  db.$on('query', ({ duration, query }) => {
    if (duration > slowQueryMs) {
      logger.warn(`Slow query (${duration} ms): ${query}`);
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
