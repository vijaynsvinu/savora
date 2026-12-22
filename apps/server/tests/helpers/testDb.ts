import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import Database from 'better-sqlite3';

import { createDb, type TDb } from '../../src/lib/db';

const MIGRATIONS_DIR = join(import.meta.dirname, '../../prisma/migrations');

export interface ITestDb {
  db: TDb;
  url: string;
  cleanup: () => Promise<void>;
}

/** A fresh database in a temp folder with every migration applied, like a first start of the server. */
export async function createTestDb(): Promise<ITestDb> {
  const folder = mkdtempSync(join(tmpdir(), 'savora-test-'));
  const filePath = join(folder, 'nested', 'test.db').replaceAll('\\', '/');
  const url = `file:${filePath}`;

  const db = await createDb(url);
  const migrations = readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d/.test(name))
    .sort();

  const sqlite = new Database(filePath);
  for (const name of migrations) {
    sqlite.exec(
      readFileSync(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8'),
    );
  }
  sqlite.close();

  return {
    db,
    url,
    cleanup: async () => {
      await db.$disconnect();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
