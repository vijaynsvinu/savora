import {
  resolveComboAvailability,
  resolveVariantPricePaise,
  type IMenuCatalogue,
  type TFoodType,
  type TMenuLanguage,
  type TOrderType,
  type TPriceOverride,
} from '@savora/shared';

import {
  readCachedCatalogue,
  type IBuiltCatalogue,
} from '../../lib/catalogueCache';
import type { TDb } from '../../lib/db';
import { readAddonGroups } from './addonGroups.service';
import { readCombos } from './combos.service';
import { servingSelect, toServing } from './serving';
import {
  readTranslations,
  TRANSLATION_ENTITY,
  type ITranslationRow,
} from './translations';

/**
 * The whole menu in one answer, for billing and captain phones. A name is in the asked language,
 * and English where that language is missing. Prices follow the price rules for this branch and order
 * type, and a dish hidden in this branch is left out, as is a combo that is not on sale. Sold-out
 * marks are this branch's. The answer is kept in memory until the menu changes.
 */
export async function getCatalogue(
  db: TDb,
  branchId: string,
  orderType: TOrderType,
  language: TMenuLanguage,
): Promise<IMenuCatalogue> {
  return readCachedCatalogue(branchId, `${orderType}:${language}`, () =>
    buildCatalogue(db, branchId, orderType, language),
  );
}

async function buildCatalogue(
  db: TDb,
  branchId: string,
  orderType: TOrderType,
  language: TMenuLanguage,
): Promise<IBuiltCatalogue> {
  // The number is read first: if a change lands while the rest is read, the data is newer than
  // the number, so a screen that compares numbers fetches once too often, never too seldom
  const lastEvent = await db.event.findFirst({
    where: { branchId, type: 'menu.changed' },
    orderBy: { seq: 'desc' },
    select: { seq: true },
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
        ...servingSelect,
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
  // The copy is good until the first of these dishes comes back
  const returns = [...soldOut.values()].flatMap((until) =>
    until ? [until.getTime()] : [],
  );
  const onSale = await readCombos(db, true);
  const comboIds = new Set(onSale.map((combo) => combo.id));
  // A combo is listed only with what is in it, so the two always agree
  const items = allItems.filter(
    (row) => !hiddenIds.has(row.id) && (!row.isCombo || comboIds.has(row.id)),
  );
  const listedIds = new Set(items.map((row) => row.id));
  const combos = onSale.filter((combo) => listedIds.has(combo.id));
  // A dish inside a combo may be hidden here, so it is not in the list but still needs its name
  const comboDishIds = combos.flatMap((combo) =>
    [
      ...combo.fixedParts,
      ...combo.choiceGroups.flatMap((group) => group.options),
    ].map((dish) => dish.itemId),
  );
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
    ? await readTranslations(db, TRANSLATION_ENTITY.item, [
        ...new Set([...listedIds, ...comboDishIds]),
      ])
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

  const stateOf = (itemId: string) => ({
    isAvailable: !soldOut.has(itemId),
    unavailableUntil: soldOut.get(itemId)?.toISOString() ?? null,
  });
  const comboDish = <TDish extends { itemId: string; itemName: string }>(
    dish: TDish,
  ) => ({
    ...dish,
    itemName: nameIn(itemNames, dish.itemId, dish.itemName),
    ...stateOf(dish.itemId),
  });

  const catalogue: IMenuCatalogue = {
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
      ...stateOf(row.id),
      serving: toServing(row),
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
    combos: combos.map((combo) => {
      // The price of each dish on its own is not sent: billing needs only the extra charges
      const fixedParts = combo.fixedParts.map(({ pricePaise: _, ...part }) =>
        comboDish(part),
      );
      const choiceGroups = combo.choiceGroups.map((group) => ({
        ...group,
        options: group.options.map(({ pricePaise: _, ...option }) =>
          comboDish(option),
        ),
      }));

      return {
        itemId: combo.id,
        ...resolveComboAvailability(stateOf(combo.id), {
          fixedParts,
          choiceGroups,
        }),
        fixedParts,
        choiceGroups,
      };
    }),
    version: lastEvent?.seq ?? 0,
  };

  return {
    catalogue,
    expiresAt: returns.length ? Math.min(...returns) : null,
  };
}
