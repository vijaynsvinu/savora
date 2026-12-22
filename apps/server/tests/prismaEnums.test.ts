import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  DEVICE_STATUSES,
  NOTIFICATION_KINDS,
  NUMBER_SERIES,
  SYNC_OPERATIONS,
} from '@savora/shared';
import { describe, expect, it } from 'vitest';

const schema = readFileSync(
  join(import.meta.dirname, '../prisma/schema.prisma'),
  'utf8',
);

function getEnumValues(name: string): string[] {
  const block = new RegExp(`enum ${name} \\{([^}]*)\\}`).exec(schema)?.[1];

  return (block ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('//'));
}

describe('enums in schema.prisma match packages/shared', () => {
  it.each([
    ['DeviceStatus', DEVICE_STATUSES],
    ['NotificationKind', NOTIFICATION_KINDS],
    ['NumberSeries', NUMBER_SERIES],
    ['SyncOperation', SYNC_OPERATIONS],
  ])('%s', (name, sharedValues) => {
    expect(getEnumValues(name)).toEqual([...sharedValues]);
  });
});

describe('every enum-like column has a CHECK in the migrations', () => {
  it('has one for each column', () => {
    // When a later migration rebuilds one of these tables, Prisma drops the CHECK.
    // Add it back by hand in that migration. See docs/decisions.md.
    const migrationsDir = join(import.meta.dirname, '../prisma/migrations');
    const sql = readdirSync(migrationsDir)
      .filter((name) => /^\d/.test(name))
      .sort()
      .map((name) =>
        readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'),
      )
      .join('\n');

    for (const column of ['status', 'kind', 'series', 'operation']) {
      expect(sql).toMatch(new RegExp(`"${column}" TEXT[^\\n]*CHECK`));
    }
  });
});
