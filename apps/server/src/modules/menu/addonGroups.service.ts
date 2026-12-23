import type {
  IAddonGroup,
  IStaffContext,
  TSaveAddonGroupBody,
} from '@savora/shared';

import type { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { announceMenuChanged } from './categories.service';

const groupSelect = {
  id: true,
  name: true,
  minPick: true,
  maxPick: true,
  addons: {
    where: { deletedAt: null },
    select: { id: true, name: true, pricePaise: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.AddonGroupSelect;

function notFound(): AppError {
  return new AppError(404, 'request.not_found', 'We could not find that.');
}

function conflict(): AppError {
  return new AppError(
    409,
    'request.conflict',
    'Someone else changed this. Please check and try again.',
  );
}

/** The live groups with their add-ons: all of them, or only the ones with these ids. */
export async function readAddonGroups(
  db: TDb | TTx,
  ids?: readonly string[],
): Promise<IAddonGroup[]> {
  return db.addonGroup.findMany({
    where: { deletedAt: null, ...(ids ? { id: { in: [...ids] } } : undefined) },
    select: groupSelect,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
}

async function readGroup(db: TDb | TTx, id: string): Promise<IAddonGroup> {
  const row = await db.addonGroup.findFirst({
    where: { id, deletedAt: null },
    select: groupSelect,
  });

  if (!row) throw notFound();

  return row;
}

export async function listAddonGroups(db: TDb): Promise<IAddonGroup[]> {
  return readAddonGroups(db);
}

/** Makes the group's add-ons exactly the ones in the body, in its order. One not listed is removed. */
async function syncAddons(
  tx: TTx,
  groupId: string,
  addons: TSaveAddonGroupBody['addons'],
): Promise<void> {
  const known = await tx.addon.findMany({
    where: { id: { in: addons.map((a) => a.id) } },
    select: { id: true, groupId: true },
  });

  // An add-on id that belongs to another group must never be taken over
  if (known.some((row) => row.groupId !== groupId)) throw conflict();

  await tx.addon.updateMany({
    where: {
      groupId,
      deletedAt: null,
      id: { notIn: addons.map((a) => a.id) },
    },
    data: { deletedAt: new Date() },
  });

  for (const [index, addon] of addons.entries()) {
    const data = {
      name: addon.name,
      pricePaise: addon.pricePaise,
      sortOrder: index,
      deletedAt: null,
    };

    await tx.addon.upsert({
      where: { id: addon.id },
      create: { id: addon.id, groupId, ...data },
      update: data,
    });
  }
}

async function saveGroup(
  tx: TTx,
  actor: IStaffContext,
  body: TSaveAddonGroupBody,
  mode: 'create' | 'update',
): Promise<IAddonGroup> {
  const before = mode === 'update' ? await readGroup(tx, body.id) : null;

  if (mode === 'create') {
    const taken = await tx.addonGroup.findUnique({
      where: { id: body.id },
      select: { id: true },
    });

    if (taken) throw conflict();
  }

  const data = {
    name: body.name,
    minPick: body.minPick,
    maxPick: body.maxPick,
    deletedAt: null,
  };

  await tx.addonGroup.upsert({
    where: { id: body.id },
    create: { id: body.id, ...data },
    update: data,
  });
  await syncAddons(tx, body.id, body.addons);

  const after = await readGroup(tx, body.id);

  await writeAuditLog(tx, {
    branchId: actor.branchId,
    entity: 'addon_group',
    entityId: body.id,
    action: 'addon_group.save',
    userId: actor.staffId,
    before,
    after,
  });
  await announceMenuChanged(tx, actor, body.id, {
    kind: 'addon_group',
    ids: [body.id],
  });

  return after;
}

export async function createAddonGroup(
  db: TDb,
  actor: IStaffContext,
  body: TSaveAddonGroupBody,
): Promise<IAddonGroup> {
  return runInTransaction(db, (tx) => saveGroup(tx, actor, body, 'create'));
}

/** The body's id is the group to change: the route puts the id from the path there. */
export async function updateAddonGroup(
  db: TDb,
  actor: IStaffContext,
  body: TSaveAddonGroupBody,
): Promise<IAddonGroup> {
  return runInTransaction(db, (tx) => saveGroup(tx, actor, body, 'update'));
}

/** Removes a group and takes it off every dish. A bill line that has its add-ons keeps its own copy. */
export async function deleteAddonGroup(
  db: TDb,
  actor: IStaffContext,
  id: string,
): Promise<void> {
  await runInTransaction(db, async (tx) => {
    const before = await readGroup(tx, id);
    const now = new Date();
    const offeredOn = await tx.itemAddonGroup.findMany({
      where: { groupId: id, deletedAt: null, item: { deletedAt: null } },
      select: { itemId: true },
    });

    await tx.itemAddonGroup.updateMany({
      where: { groupId: id, deletedAt: null },
      data: { deletedAt: now },
    });
    await tx.addon.updateMany({
      where: { groupId: id, deletedAt: null },
      data: { deletedAt: now },
    });
    await tx.addonGroup.update({ where: { id }, data: { deletedAt: now } });
    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'addon_group',
      entityId: id,
      action: 'addon_group.delete',
      userId: actor.staffId,
      before,
    });
    await announceMenuChanged(tx, actor, id, {
      kind: 'addon_group',
      ids: [id],
    });

    // The dishes that offered it changed too, for a screen that reloads dishes and not groups
    if (offeredOn.length > 0) {
      const itemIds = offeredOn.map((link) => link.itemId);

      await announceMenuChanged(tx, actor, itemIds[0]!, {
        kind: 'item',
        ids: itemIds,
      });
    }
  });
}
