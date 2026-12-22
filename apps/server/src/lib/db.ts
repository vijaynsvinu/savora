import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

import { PrismaClient } from '../generated/prisma/client';

export type TDb = PrismaClient;

/** The file path inside a SQLite URL like `file:./data/savora.db`. */
function getFilePath(databaseUrl: string): string {
  return databaseUrl.replace(/^file:/, '');
}

/**
 * Opens the database and sets it up for one writer with many readers.
 * These PRAGMA lines are the only SQLite-specific code in the app. Everything else goes through Prisma.
 */
export async function createDb(databaseUrl: string): Promise<TDb> {
  mkdirSync(dirname(getFilePath(databaseUrl)), { recursive: true });

  const db = new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: databaseUrl }),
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
