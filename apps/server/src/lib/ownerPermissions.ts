import { getDefaultRole, PERMISSIONS } from '@savora/shared';

import type { TDb } from './db';
import { logger } from './logger';

/**
 * The Owner role always has every permission (docs/rules/permissions.md). Setup gives it the whole
 * list as it is then, so when a later version adds a permission, an existing restaurant's Owner would
 * be missing it. This runs when the server starts and adds what is missing. It never takes anything
 * away, so it cannot undo a change on any other role. Returns how many permissions it added.
 */
export async function ensureOwnerPermissions(db: TDb): Promise<number> {
  const owners = await db.role.findMany({
    where: { name: getDefaultRole('owner').name, deletedAt: null },
    select: {
      id: true,
      permissions: { select: { permission: true, deletedAt: true } },
    },
  });
  let added = 0;

  for (const owner of owners) {
    const have = new Set(
      owner.permissions
        .filter((row) => row.deletedAt === null)
        .map((row) => row.permission),
    );

    for (const permission of PERMISSIONS) {
      if (have.has(permission)) continue;

      await db.rolePermission.upsert({
        where: { roleId_permission: { roleId: owner.id, permission } },
        create: { roleId: owner.id, permission },
        update: { deletedAt: null },
      });
      added += 1;
    }
  }

  if (added > 0) logger.info(`Gave the Owner role ${added} new permission(s).`);

  return added;
}
