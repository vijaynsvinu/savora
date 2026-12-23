import type {
  IMenuCatalogue,
  TFoodType,
  TMenuLanguage,
  TOrderType,
} from '@savora/shared';

import type { TDb } from '../../lib/db';
import {
  readTranslations,
  TRANSLATION_ENTITY,
  type ITranslationRow,
} from './translations';

/**
 * The whole menu in one answer, for billing and captain phones. A name is in the asked language,
 * and English where that language is missing. Prices are the dishes' own for now: the price of
 * another branch or order type (menu-addons-and-prices), sold-out marks (menu-availability),
 * add-ons and combos are added as those features are built.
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
  const [categories, items] = await Promise.all([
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
  ]);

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
      isAvailable: true,
      unavailableUntil: null,
      quickKey: null,
      variants: row.variants,
      addonGroupIds: [],
    })),
    addonGroups: [],
    combos: [],
    version: lastEvent._max.seq ?? 0,
  };
}
