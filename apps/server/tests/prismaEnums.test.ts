import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  DEVICE_STATUSES,
  FOOD_TYPES,
  NOTIFICATION_KINDS,
  NUMBER_SERIES,
  STAFF_STATUSES,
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
    ['FoodType', FOOD_TYPES],
    ['NotificationKind', NOTIFICATION_KINDS],
    ['NumberSeries', NUMBER_SERIES],
    ['StaffStatus', STAFF_STATUSES],
    ['SyncOperation', SYNC_OPERATIONS],
  ])('%s', (name, sharedValues) => {
    expect(getEnumValues(name)).toEqual([...sharedValues]);
  });
});
