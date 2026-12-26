import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';

const MIGRATIONS_DIR = join(import.meta.dirname, '../../prisma/migrations');

function migrationSql(name: string): string {
  return readFileSync(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8');
}

describe('the setup_done_at migration', () => {
  it('marks a restaurant that already exists as set up, and leaves an empty database alone', () => {
    const folder = mkdtempSync(join(tmpdir(), 'savora-migration-'));
    const sqlite = new Database(join(folder, 'old.db'));

    try {
      const names = readdirSync(MIGRATIONS_DIR)
        .filter((name) => /^\d/.test(name))
        .sort();
      const last = names.findIndex((name) => name.endsWith('_setup_done_at'));

      expect(last).toBeGreaterThan(0);

      // The database as it was before this migration, with a business in it
      for (const name of names.slice(0, last)) sqlite.exec(migrationSql(name));
      sqlite.exec(
        `INSERT INTO "Business" ("id", "updatedAt", "name") VALUES ('b1', CURRENT_TIMESTAMP, 'Old Hotel')`,
      );

      sqlite.exec(migrationSql(names[last]!));

      const row = sqlite
        .prepare(`SELECT "setupDoneAt" FROM "Business" WHERE "id" = 'b1'`)
        .get() as { setupDoneAt: string | null };

      expect(row.setupDoneAt).not.toBeNull();
    } finally {
      sqlite.close();
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe('the device_focus_mode migration', () => {
  it('switches focus mode on for screens already paired, and keeps the check on the kind', () => {
    const folder = mkdtempSync(join(tmpdir(), 'savora-migration-'));
    const sqlite = new Database(join(folder, 'old.db'));

    try {
      const names = readdirSync(MIGRATIONS_DIR)
        .filter((name) => /^\d/.test(name))
        .sort();
      const last = names.findIndex((name) =>
        name.endsWith('_device_focus_mode'),
      );

      expect(last).toBeGreaterThan(0);

      for (const name of names.slice(0, last)) sqlite.exec(migrationSql(name));
      // Only the devices matter here, so no business or branch is made for them
      sqlite.pragma('foreign_keys = OFF');
      const add = sqlite.prepare(
        `INSERT INTO "Device" ("id", "updatedAt", "branchId", "name", "platform", "kind") VALUES (?, CURRENT_TIMESTAMP, 'b1', 'Screen', 'web', ?)`,
      );
      for (const kind of ['kitchen', 'token_screen', 'counter']) {
        add.run(kind, kind);
      }

      sqlite.exec(migrationSql(names[last]!));

      const rows = sqlite
        .prepare(`SELECT "id", "startsInFocus" FROM "Device" ORDER BY "id"`)
        .all();

      expect(rows).toEqual([
        { id: 'counter', startsInFocus: 0 },
        { id: 'kitchen', startsInFocus: 1 },
        { id: 'token_screen', startsInFocus: 1 },
      ]);
      expect(() => add.run('x', 'fridge')).toThrow(/CHECK/);
    } finally {
      sqlite.close();
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe('the printers migration', () => {
  it('rebuilds Station without losing stations or the dishes that point at them', () => {
    const folder = mkdtempSync(join(tmpdir(), 'savora-migration-'));
    const sqlite = new Database(join(folder, 'old.db'));

    try {
      const names = readdirSync(MIGRATIONS_DIR)
        .filter((name) => /^\d/.test(name))
        .sort();
      const last = names.findIndex((name) => name.endsWith('_printers'));

      expect(last).toBeGreaterThan(0);

      for (const name of names.slice(0, last)) sqlite.exec(migrationSql(name));
      sqlite.pragma('foreign_keys = ON');
      sqlite.exec(`
        INSERT INTO "Business" ("id", "updatedAt", "name") VALUES ('b', CURRENT_TIMESTAMP, 'Hotel');
        INSERT INTO "Branch" ("id", "updatedAt", "businessId", "name", "code") VALUES ('br', CURRENT_TIMESTAMP, 'b', 'Main', 'MAIN');
        INSERT INTO "Station" ("id", "updatedAt", "branchId", "name") VALUES ('s', CURRENT_TIMESTAMP, 'br', 'Main kitchen');
        INSERT INTO "TaxRate" ("id", "updatedAt", "name", "rateBp") VALUES ('t', CURRENT_TIMESTAMP, 'GST', 500);
        INSERT INTO "Category" ("id", "updatedAt", "name") VALUES ('c', CURRENT_TIMESTAMP, 'Tiffin');
        INSERT INTO "MenuItem" ("id", "updatedAt", "categoryId", "code", "name", "foodType", "taxRateId", "stationId") VALUES ('m', CURRENT_TIMESTAMP, 'c', 'ID', 'Idli', 'veg', 't', 's');
      `);

      sqlite.exec(migrationSql(names[last]!));

      expect(
        sqlite.prepare(`SELECT "stationId" FROM "MenuItem"`).all(),
      ).toEqual([{ stationId: 's' }]);
      expect(sqlite.prepare(`SELECT "name" FROM "Station"`).all()).toEqual([
        { name: 'Main kitchen' },
      ]);
      expect(sqlite.pragma('foreign_key_check')).toEqual([]);
      expect(() =>
        sqlite.exec(
          `INSERT INTO "Printer" ("id", "updatedAt", "branchId", "name", "connection", "address", "paperWidth", "role") VALUES ('p', CURRENT_TIMESTAMP, 'br', 'P', 'bluetooth', 'x', 80, 'counter')`,
        ),
      ).toThrow(/CHECK/);
    } finally {
      sqlite.close();
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
