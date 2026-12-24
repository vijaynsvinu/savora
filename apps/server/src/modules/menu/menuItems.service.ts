import type {
  IMenuItemDetail,
  IMenuItemRow,
  IStaffContext,
  TFoodType,
  TOrderType,
  TSaveMenuItemBody,
} from '@savora/shared';
import type { menuItemListQuerySchema } from '@savora/shared';
import type { z } from 'zod';

import type { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { announceMenuChanged, getSubtreeIds } from './categories.service';
import { assertNotInCombo, refreshCombosWith } from './comboLinks';
import {
  servingSelect,
  syncServingTimes,
  toServing,
  toServingDays,
} from './serving';
import {
  readTranslations,
  removeTranslations,
  replaceTranslations,
  TRANSLATION_ENTITY,
} from './translations';

type TListQuery = z.infer<typeof menuItemListQuerySchema>;

const itemSelect = {
  id: true,
  categoryId: true,
  code: true,
  name: true,
  description: true,
  photoPath: true,
  foodType: true,
  taxRateId: true,
  stationId: true,
  isCombo: true,
  ...servingSelect,
  variants: {
    where: { deletedAt: null },
    select: { id: true, name: true, pricePaise: true, isDefault: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.MenuItemSelect;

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

/** The photo is saved as a path under the media folder (see menuPhotos.service.ts); the app serves it under /media. */
export function toPhotoUrl(photoPath: string | null): string | null {
  return photoPath ? `/media/${photoPath}` : null;
}

export async function readMenuItem(
  db: TDb | TTx,
  id: string,
): Promise<IMenuItemDetail> {
  const row = await db.menuItem.findFirst({
    where: { id, deletedAt: null },
    select: itemSelect,
  });

  if (!row) throw notFound();

  const translations = await readTranslations(db, TRANSLATION_ENTITY.item, [
    id,
  ]);
  const { photoPath, servingDays, servingTimes, ...rest } = row;
  const [links, overrides, hidden] = await Promise.all([
    db.itemAddonGroup.findMany({
      where: { itemId: id, deletedAt: null, group: { deletedAt: null } },
      select: { groupId: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    }),
    db.priceOverride.findMany({
      where: { deletedAt: null, variant: { itemId: id, deletedAt: null } },
      select: {
        variantId: true,
        branchId: true,
        orderType: true,
        pricePaise: true,
      },
      orderBy: [
        { variantId: 'asc' },
        { branchId: 'asc' },
        { orderType: 'asc' },
      ],
    }),
    db.branchItem.findMany({
      where: { itemId: id, isHidden: true, deletedAt: null },
      select: { branchId: true },
      orderBy: { branchId: 'asc' },
    }),
  ]);

  return {
    ...rest,
    serving: toServing({ servingDays, servingTimes }),
    photoUrl: toPhotoUrl(photoPath),
    addonGroupIds: links.map((link) => link.groupId),
    overrides: overrides.map((o) => ({
      ...o,
      orderType: o.orderType as TOrderType | null,
    })),
    hiddenInBranchIds: hidden.map((row) => row.branchId),
    translations: translations.get(id) ?? [],
  };
}

export async function getMenuItem(
  db: TDb,
  id: string,
): Promise<IMenuItemDetail> {
  return readMenuItem(db, id);
}

/** The items for the menu table. A category includes the ones under it. */
export async function listMenuItems(
  db: TDb,
  query: TListQuery,
): Promise<IMenuItemRow[]> {
  const categoryIds = query.categoryId
    ? getSubtreeIds(
        await db.category.findMany({
          where: { deletedAt: null },
          select: {
            id: true,
            parentId: true,
            name: true,
            sortOrder: true,
            colour: true,
          },
        }),
        query.categoryId,
      )
    : undefined;
  const rows = await db.menuItem.findMany({
    where: {
      deletedAt: null,
      // Combos have their own list
      isCombo: false,
      ...(categoryIds ? { categoryId: { in: categoryIds } } : undefined),
      ...(query.stationId ? { stationId: query.stationId } : undefined),
    },
    select: itemSelect,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });

  // The search is done here, not with a database LIKE, where % and _ would act as wildcards
  const search = query.q?.toLowerCase();
  const matching = search
    ? rows.filter(
        (row) =>
          row.name.toLowerCase().includes(search) ||
          row.code.toLowerCase().includes(search),
      )
    : rows;

  return matching.map((row) => {
    const first = row.variants.find((v) => v.isDefault) ?? row.variants[0];

    return {
      id: row.id,
      code: row.code,
      name: row.name,
      categoryId: row.categoryId,
      stationId: row.stationId,
      taxRateId: row.taxRateId,
      foodType: row.foodType as TFoodType,
      photoUrl: toPhotoUrl(row.photoPath),
      isCombo: row.isCombo,
      serving: toServing(row),
      pricePaise: first?.pricePaise ?? 0,
      variantCount: row.variants.length,
    };
  });
}

function unknownReference(field: string): AppError {
  return new AppError(
    400,
    'menu.unknown_reference',
    'The category, GST rate or kitchen station you picked does not exist any more. Pick another.',
    { field },
  );
}

/** The category, GST rate and kitchen station exist, and the station is one of this branch's. */
async function checkReferences(
  tx: TTx,
  actor: IStaffContext,
  body: TSaveMenuItemBody,
): Promise<void> {
  const [category, taxRate, station] = await Promise.all([
    tx.category.findFirst({
      where: { id: body.categoryId, deletedAt: null },
      select: { id: true },
    }),
    tx.taxRate.findFirst({
      where: { id: body.taxRateId, deletedAt: null },
      select: { id: true },
    }),
    tx.station.findFirst({
      where: { id: body.stationId, branchId: actor.branchId, deletedAt: null },
      select: { id: true },
    }),
  ]);

  if (!category) throw unknownReference('categoryId');
  if (!taxRate) throw unknownReference('taxRateId');
  if (!station) throw unknownReference('stationId');
}

/** A combo is changed on its own page: a dish save would replace its size and lose its parts. */
function assertIsDish(item: IMenuItemDetail): void {
  if (item.isCombo) {
    throw new AppError(
      409,
      'menu.is_combo',
      'This is a combo. Change it on the Combos page.',
    );
  }
}

/** The short code is one dish's alone. The check and the save run in the same transaction. */
export async function checkCodeFree(
  tx: TTx,
  body: { id: string; code: string },
): Promise<void> {
  const other = await tx.menuItem.findFirst({
    where: { code: body.code, deletedAt: null, id: { not: body.id } },
    select: { id: true },
  });

  if (other) {
    throw new AppError(
      409,
      'menu.code_taken',
      'Another dish already has that short code. Use a different one.',
      { code: body.code },
    );
  }
}

/** Makes the item's sizes exactly the ones in the body, in its order. A size not listed is removed. */
async function syncVariants(
  tx: TTx,
  itemId: string,
  variants: TSaveMenuItemBody['variants'],
): Promise<void> {
  const known = await tx.itemVariant.findMany({
    where: { id: { in: variants.map((v) => v.id) } },
    select: { id: true, itemId: true },
  });

  // A size id that belongs to another dish must never be taken over
  if (known.some((row) => row.itemId !== itemId)) throw conflict();

  const removed = {
    itemId,
    deletedAt: null,
    id: { notIn: variants.map((v) => v.id) },
  };
  const now = new Date();

  await assertNotInCombo(tx, removed);
  // The prices of a removed size go with it
  await tx.priceOverride.updateMany({
    where: { deletedAt: null, variant: removed },
    data: { deletedAt: now },
  });
  await tx.itemVariant.updateMany({ where: removed, data: { deletedAt: now } });

  for (const [index, variant] of variants.entries()) {
    const data = {
      name: variant.name,
      pricePaise: variant.pricePaise,
      isDefault: variant.isDefault,
      sortOrder: index,
      deletedAt: null,
    };

    await tx.itemVariant.upsert({
      where: { id: variant.id },
      create: { id: variant.id, itemId, ...data },
      update: data,
    });
  }
}

async function saveItem(
  tx: TTx,
  actor: IStaffContext,
  body: TSaveMenuItemBody,
  mode: 'create' | 'update',
): Promise<IMenuItemDetail> {
  const before = mode === 'update' ? await readMenuItem(tx, body.id) : null;

  if (before) assertIsDish(before);

  if (mode === 'create') {
    const taken = await tx.menuItem.findUnique({
      where: { id: body.id },
      select: { id: true },
    });

    if (taken) throw conflict();
  }

  await checkReferences(tx, actor, body);
  await checkCodeFree(tx, body);

  const data = {
    categoryId: body.categoryId,
    taxRateId: body.taxRateId,
    stationId: body.stationId,
    code: body.code,
    name: body.name,
    description: body.description,
    foodType: body.foodType,
    servingDays: toServingDays(body.serving.days),
  };

  if (mode === 'create') {
    await tx.menuItem.create({ data: { id: body.id, ...data } });
  } else {
    await tx.menuItem.update({ where: { id: body.id }, data });
  }

  await syncVariants(tx, body.id, body.variants);
  await syncServingTimes(tx, body.id, body.serving.times);
  await replaceTranslations(
    tx,
    TRANSLATION_ENTITY.item,
    body.id,
    body.translations,
  );

  // A combo shows its dishes' names, sizes and prices and takes their veg mark, so a changed dish
  // changes its combos too
  const comboIds = before ? await refreshCombosWith(tx, body.id) : [];
  const after = await readMenuItem(tx, body.id);

  await writeAuditLog(tx, {
    branchId: actor.branchId,
    entity: 'menu_item',
    entityId: body.id,
    action: 'menu_item.save',
    userId: actor.staffId,
    ...(before ? { before } : undefined),
    after,
  });
  await announceMenuChanged(tx, actor, body.id, {
    kind: 'item',
    ids: [body.id, ...comboIds],
  });

  return after;
}

export async function createMenuItem(
  db: TDb,
  actor: IStaffContext,
  body: TSaveMenuItemBody,
): Promise<IMenuItemDetail> {
  return runInTransaction(db, (tx) => saveItem(tx, actor, body, 'create'));
}

/** The body's id is the item to change: the route puts the id from the path there. */
export async function updateMenuItem(
  db: TDb,
  actor: IStaffContext,
  body: TSaveMenuItemBody,
): Promise<IMenuItemDetail> {
  return runInTransaction(db, (tx) => saveItem(tx, actor, body, 'update'));
}

/** Marks a dish or combo, and everything that is only about it, as removed. */
export async function removeItem(
  tx: TTx,
  actor: IStaffContext,
  id: string,
  action: 'menu_item.delete' | 'combo.delete',
  before: object,
): Promise<void> {
  const now = new Date();

  await tx.menuItem.update({ where: { id }, data: { deletedAt: now } });
  await tx.itemVariant.updateMany({
    where: { itemId: id, deletedAt: null },
    data: { deletedAt: now },
  });
  await tx.priceOverride.updateMany({
    where: { deletedAt: null, variant: { itemId: id } },
    data: { deletedAt: now },
  });
  await tx.itemAddonGroup.updateMany({
    where: { itemId: id, deletedAt: null },
    data: { deletedAt: now },
  });
  await tx.branchItem.updateMany({
    where: { itemId: id, deletedAt: null },
    data: { deletedAt: now },
  });
  await syncServingTimes(tx, id, []);
  await removeTranslations(tx, TRANSLATION_ENTITY.item, id);
  await writeAuditLog(tx, {
    branchId: actor.branchId,
    entity: 'menu_item',
    entityId: id,
    action,
    userId: actor.staffId,
    before,
  });
  await announceMenuChanged(tx, actor, id, { kind: 'item', ids: [id] });
}

/**
 * Removes a dish (kept in the database as deleted). A bill that has it keeps its own line. A dish
 * that is in a combo cannot be removed (409 menu.used_in_combo).
 */
export async function deleteMenuItem(
  db: TDb,
  actor: IStaffContext,
  id: string,
): Promise<void> {
  await runInTransaction(db, async (tx) => {
    const before = await readMenuItem(tx, id);

    assertIsDish(before);
    await assertNotInCombo(tx, { itemId: id });
    await removeItem(tx, actor, id, 'menu_item.delete', before);
  });
}
