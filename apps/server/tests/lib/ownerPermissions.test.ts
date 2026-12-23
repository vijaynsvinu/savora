import { PERMISSIONS } from '@savora/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ensureOwnerPermissions } from '../../src/lib/ownerPermissions';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.cleanup();
});

async function permissionsOf(name: string): Promise<string[]> {
  const role = await testDb.db.role.findFirstOrThrow({
    where: { name },
    include: { permissions: { where: { deletedAt: null } } },
  });

  return role.permissions.map((row) => row.permission).sort();
}

describe('ensureOwnerPermissions', () => {
  it('gives an Owner that was set up before a permission existed the new one, and nothing else changes', async () => {
    const withoutNew = PERMISSIONS.filter((p) => p !== 'branch.all');

    await testDb.db.role.create({
      data: {
        name: 'Owner',
        permissions: {
          create: withoutNew.map((permission) => ({ permission })),
        },
      },
    });
    await testDb.db.role.create({
      data: {
        name: 'Manager',
        permissions: { create: [{ permission: 'menu.manage' }] },
      },
    });

    expect(await ensureOwnerPermissions(testDb.db)).toBe(1);
    expect(await permissionsOf('Owner')).toEqual([...PERMISSIONS].sort());
    // Another role is never touched
    expect(await permissionsOf('Manager')).toEqual(['menu.manage']);
  });

  it('does nothing when the Owner has everything, and brings back one that was removed', async () => {
    expect(await ensureOwnerPermissions(testDb.db)).toBe(0);

    await testDb.db.rolePermission.updateMany({
      where: { permission: 'branch.all', role: { name: 'Owner' } },
      data: { deletedAt: new Date() },
    });

    expect(await ensureOwnerPermissions(testDb.db)).toBe(1);
    expect(await permissionsOf('Owner')).toEqual([...PERMISSIONS].sort());
  });

  it('does nothing in a database with no Owner yet', async () => {
    const empty = await createTestDb();

    try {
      expect(await ensureOwnerPermissions(empty.db)).toBe(0);
    } finally {
      await empty.cleanup();
    }
  });
});
