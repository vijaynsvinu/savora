import {
  resolveVariantPricePaise,
  type IMenuCatalogue,
  type TFoodType,
  type TMenuLanguage,
  type TOrderType,
  type TPriceOverride,
} from '@savora/shared';

import type { TDb } from '../../lib/db';
import { readAddonGroups } from './addonGroups.service';
import {
  readTranslations,
  TRANSLATION_ENTITY,
  type ITranslationRow,
} from './translations';

/**
 * The whole menu in one answer, for billing and captain phones. A name is in the asked language,
 * and English where that language is missing. Prices follow the price rules for this branch and order
 * type, and a dish hidden in this branch is left out. Sold-out marks (menu-availability) and combos
 * are added as those features are built.
 */
export async function getCatalogue(
  db: TDb,
  branchId: string,
  orderType: TOrderType,
  language: TMenuLanguage,
): Promise<IMenuCatalogue> {
  // The number is read first: if a change lands while the rest is read, the data is newer than
  // the number, so a screen that compares numbers fetches once too often, never too seldom
  const lastEvent = await db.event.aggregate({
    where: { branchId, type: 'menu.changed' },
    _max: { seq: true },
  });
  const [categories, allItems, switches, overrides, links] = await Promise.all([
    db.category.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        parentId: true,
        name: true,
        colour: true,
        sortOrder: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    }),
    db.menuItem.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        categoryId: true,
        code: true,
        name: true,
        photoPath: true,
        foodType: true,
        isCombo: true,
        variants: {
          where: { deletedAt: null },
          select: { id: true, name: true, pricePaise: true, isDefault: true },
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    }),
    // This branch's switches: hidden dishes and the sold out ones
    db.branchItem.findMany({
      where: { branchId, deletedAt: null },
      select: {
        itemId: true,
        isHidden: true,
        isAvailable: true,
        unavailableUntil: true,
      },
    }),
    // Only the prices that can apply here: this branch or every branch, this order type or every one
    db.priceOverride.findMany({
      where: {
        deletedAt: null,
        AND: [
          { OR: [{ branchId: null }, { branchId }] },
          { OR: [{ orderType: null }, { orderType }] },
        ],
        variant: { deletedAt: null, item: { deletedAt: null } },
      },
      select: {
        id: true,
        variantId: true,
        branchId: true,
        orderType: true,
        pricePaise: true,
      },
    }),
    db.itemAddonGroup.findMany({
      where: {
        deletedAt: null,
        group: { deletedAt: null },
        item: { deletedAt: null },
      },
      select: { itemId: true, groupId: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    }),
  ]);

  // A dish hidden in this branch is not in its catalogue at all (not even grey, like sold out)
  const hiddenIds = new Set(
    switches.filter((row) => row.isHidden).map((row) => row.itemId),
  );
  // A dish counts as sold out until its time has passed, even before the one-minute job turns it on
  const now = Date.now();
  const soldOut = new Map(
    switches
      .filter(
        (row) =>
          !row.isAvailable &&
          (!row.unavailableUntil || row.unavailableUntil.getTime() > now),
      )
      .map((row) => [row.itemId, row.unavailableUntil]),
  );
  const items = allItems.filter((row) => !hiddenIds.has(row.id));
  const priceRules: TPriceOverride[] = overrides.map((row) => ({
    ...row,
    orderType: row.orderType as TOrderType | null,
  }));
  const groupIdsByItem = new Map<string, string[]>();

  for (const link of links) {
    groupIdsByItem.set(link.itemId, [
      ...(groupIdsByItem.get(link.itemId) ?? []),
      link.groupId,
    ]);
  }

  const offeredGroupIds = [
    ...new Set(items.flatMap((row) => groupIdsByItem.get(row.id) ?? [])),
  ];
  const addonGroups = await readAddonGroups(db, offeredGroupIds);

  const wantsOther = language !== 'en';
  const categoryNames = wantsOther
    ? await readTranslations(
        db,
        TRANSLATION_ENTITY.category,
        categories.map((row) => row.id),
      )
    : new Map<string, ITranslationRow[]>();
  const itemNames = wantsOther
    ? await readTranslations(
        db,
        TRANSLATION_ENTITY.item,
        items.map((row) => row.id),
      )
    : new Map<string, ITranslationRow[]>();

  const nameIn = (
    map: Map<string, ITranslationRow[]>,
    id: string,
    english: string,
  ): string =>
    map
      .get(id)
      ?.find((row) => row.language === language && row.field === 'name')
      ?.value ?? english;

  return {
    orderType,
    language,
    categories: categories.map((row) => ({
      id: row.id,
      name: nameIn(categoryNames, row.id, row.name),
      parentId: row.parentId,
      colour: row.colour,
      sortOrder: row.sortOrder,
    })),
    items: items.map((row) => ({
      id: row.id,
      code: row.code,
      name: nameIn(itemNames, row.id, row.name),
      categoryId: row.categoryId,
      foodType: row.foodType as TFoodType,
      photoUrl: row.photoPath ? `/media/${row.photoPath}` : null,
      isCombo: row.isCombo,
      isAvailable: !soldOut.has(row.id),
      unavailableUntil: soldOut.get(row.id)?.toISOString() ?? null,
      quickKey: null,
      variants: row.variants.map((variant) => ({
        ...variant,
        pricePaise: resolveVariantPricePaise(variant, priceRules, {
          branchId,
          orderType,
        }),
      })),
      addonGroupIds: groupIdsByItem.get(row.id) ?? [],
    })),
    addonGroups,
    combos: [],
    version: lastEvent._max.seq ?? 0,
  };
}
