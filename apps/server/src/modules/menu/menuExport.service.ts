import {
  ADDON_HEADINGS,
  CATEGORY_PATH_SEPARATOR,
  COMBO_HEADINGS,
  DISH_HEADINGS,
  FOOD_TYPES,
  MAX_IMPORT_ROWS,
  MENU_SHEET_NAMES,
  PRICE_HEADINGS,
  SHEET_ALL_BRANCHES,
  SHEET_ALL_ORDER_TYPES,
  SHEET_FOOD_TYPES,
  SHEET_LANGUAGES,
  SHEET_ORDER_TYPES,
  SIZE_HEADINGS,
  type IStaffContext,
  type TFoodType,
  type TMenuExportQuery,
  type TMenuLanguage,
  type TOrderType,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import { writeWorkbook, type ISheet, type ISheetColumn } from '../../lib/excel';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { readAddonGroups } from './addonGroups.service';
import { readCombos } from './combos.service';
import {
  readTranslations,
  TRANSLATION_ENTITY,
  type ITranslationRow,
} from './translations';

type TLanguage = Exclude<TMenuLanguage, 'en'>;

const LANGUAGES = Object.keys(SHEET_LANGUAGES) as TLanguage[];

const toRupees = (paise: number) => paise / 100;

/** Every live category's path, like "Tiffin > Dosa", in the order the menu shows them. */
async function readCategoryPaths(tx: TTx): Promise<Map<string, string>> {
  const rows = await tx.category.findMany({
    where: { deletedAt: null },
    select: { id: true, parentId: true, name: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
  });
  const paths = new Map<string, string>();
  const addUnder = (parentId: string | null, prefix: string): void => {
    for (const row of rows.filter((r) => r.parentId === parentId)) {
      const path = prefix + row.name;

      paths.set(row.id, path);
      addUnder(row.id, path + CATEGORY_PATH_SEPARATOR);
    }
  };

  addUnder(null, '');

  return paths;
}

/** The dishes with their sizes, in category order and then by name. Combos are read apart. */
async function readDishes(tx: TTx, paths: Map<string, string>) {
  const rows = await tx.menuItem.findMany({
    where: { isCombo: false, deletedAt: null },
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      categoryId: true,
      foodType: true,
      taxRate: { select: { rateBp: true } },
      station: { select: { name: true } },
      variants: {
        where: { deletedAt: null },
        select: { id: true, name: true, pricePaise: true, isDefault: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      },
      addonGroups: {
        where: { deletedAt: null },
        select: { groupId: true },
      },
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const order = [...paths.keys()];

  return (
    rows
      // A dish removed while it was being read has no size left: leave it out
      .filter((row) => row.variants.length > 0)
      .sort((a, b) => order.indexOf(a.categoryId) - order.indexOf(b.categoryId))
      .map((row) => {
        const first = row.variants.find((v) => v.isDefault) ?? row.variants[0]!;

        return {
          ...row,
          category: paths.get(row.categoryId) ?? '',
          first,
          others: row.variants.filter((v) => v.id !== first.id),
        };
      })
  );
}

type TDish = Awaited<ReturnType<typeof readDishes>>[number];

/** A column for each field in each of the other languages, like "Name (Kannada)". */
function languageColumns(fields: [string, number][]): ISheetColumn[] {
  return LANGUAGES.flatMap((language) =>
    fields.map(([heading, width]) => ({
      heading: `${heading} (${SHEET_LANGUAGES[language]})`,
      width,
      kind: 'text' as const,
    })),
  );
}

/** The cells under `languageColumns`, for the same fields in the same order. */
function languageCells(
  translations: ITranslationRow[] = [],
  fields: ITranslationRow['field'][],
): (string | null)[] {
  return LANGUAGES.flatMap((language) =>
    fields.map(
      (field) =>
        translations.find((t) => t.language === language && t.field === field)
          ?.value ?? null,
    ),
  );
}

function dishesSheet(
  dishes: TDish[],
  translations: Map<string, ITranslationRow[]> | null,
): ISheet {
  const columns: ISheetColumn[] = [
    { heading: DISH_HEADINGS.code, width: 10, kind: 'text' },
    { heading: DISH_HEADINGS.name, width: 32, kind: 'text' },
    { heading: DISH_HEADINGS.category, width: 24, kind: 'text' },
    { heading: DISH_HEADINGS.foodType, width: 12 },
    { heading: DISH_HEADINGS.gstPercent, width: 8 },
    { heading: DISH_HEADINGS.station, width: 16, kind: 'text' },
    { heading: DISH_HEADINGS.size, width: 12, kind: 'text' },
    { heading: DISH_HEADINGS.price, width: 10, kind: 'money' },
    { heading: DISH_HEADINGS.description, width: 40, kind: 'text' },
  ];

  if (translations) {
    columns.push(
      ...languageColumns([
        [DISH_HEADINGS.name, 24],
        [DISH_HEADINGS.description, 30],
      ]),
    );
  }

  const rows = dishes.map((dish) => {
    const cells = [
      dish.code,
      dish.name,
      dish.category,
      SHEET_FOOD_TYPES[dish.foodType as TFoodType],
      dish.taxRate.rateBp / 100,
      dish.station.name,
      dish.first.name,
      toRupees(dish.first.pricePaise),
      dish.description,
    ];

    if (translations) {
      cells.push(
        ...languageCells(translations.get(dish.id), ['name', 'description']),
      );
    }

    return cells;
  });

  return { name: MENU_SHEET_NAMES.dishes, columns, rows };
}

function sizesSheet(dishes: TDish[]): ISheet {
  return {
    name: MENU_SHEET_NAMES.sizes,
    columns: [
      { heading: SIZE_HEADINGS.code, width: 10, kind: 'text' },
      { heading: SIZE_HEADINGS.size, width: 16, kind: 'text' },
      { heading: SIZE_HEADINGS.price, width: 10, kind: 'money' },
    ],
    rows: dishes.flatMap((dish) =>
      dish.others.map((size) => [
        dish.code,
        size.name,
        toRupees(size.pricePaise),
      ]),
    ),
  };
}

interface IPrice {
  variantId: string;
  branch: string;
  orderType: string;
  price: number;
}

/** The branch and order type prices of every size, grouped by size. */
async function readPrices(
  tx: TTx,
  branches: { id: string; name: string }[],
): Promise<Map<string, IPrice[]>> {
  const rows = await tx.priceOverride.findMany({
    where: { deletedAt: null, variant: { deletedAt: null } },
    select: {
      variantId: true,
      branchId: true,
      orderType: true,
      pricePaise: true,
    },
    orderBy: [{ branchId: 'asc' }, { orderType: 'asc' }, { id: 'asc' }],
  });
  const names = new Map(branches.map((b) => [b.id, b.name]));
  const bySize = new Map<string, IPrice[]>();

  for (const row of rows) {
    const branch = row.branchId ? names.get(row.branchId) : SHEET_ALL_BRANCHES;

    // A price left behind for a branch that was removed is not used anywhere
    if (!branch) continue;

    const list = bySize.get(row.variantId) ?? [];

    list.push({
      variantId: row.variantId,
      branch,
      orderType: row.orderType
        ? SHEET_ORDER_TYPES[row.orderType as TOrderType]
        : SHEET_ALL_ORDER_TYPES,
      price: toRupees(row.pricePaise),
    });
    bySize.set(row.variantId, list);
  }

  return bySize;
}

function pricesSheet(
  dishes: TDish[],
  prices: Map<string, IPrice[]>,
  withOtherSizes: boolean,
): ISheet {
  return {
    name: MENU_SHEET_NAMES.prices,
    columns: [
      { heading: PRICE_HEADINGS.code, width: 10, kind: 'text' },
      { heading: PRICE_HEADINGS.size, width: 16, kind: 'text' },
      { heading: PRICE_HEADINGS.branch, width: 24, kind: 'text' },
      { heading: PRICE_HEADINGS.orderType, width: 16, kind: 'text' },
      { heading: PRICE_HEADINGS.price, width: 10, kind: 'money' },
    ],
    rows: dishes.flatMap((dish) =>
      [dish.first, ...(withOtherSizes ? dish.others : [])].flatMap((size) =>
        (prices.get(size.id) ?? []).map((p) => [
          dish.code,
          size.name,
          p.branch,
          p.orderType,
          p.price,
        ]),
      ),
    ),
  };
}

async function addonsSheet(tx: TTx, dishes: TDish[]): Promise<ISheet> {
  const groups = await readAddonGroups(tx);

  return {
    name: MENU_SHEET_NAMES.addons,
    columns: [
      { heading: ADDON_HEADINGS.group, width: 24 },
      { heading: ADDON_HEADINGS.minPick, width: 14 },
      { heading: ADDON_HEADINGS.maxPick, width: 14 },
      { heading: ADDON_HEADINGS.addon, width: 24 },
      { heading: ADDON_HEADINGS.price, width: 10, kind: 'money' },
      { heading: ADDON_HEADINGS.dishes, width: 40 },
    ],
    rows: groups.flatMap((group) => {
      const offeredBy = dishes
        .filter((d) => d.addonGroups.some((g) => g.groupId === group.id))
        .map((d) => d.code)
        .join(', ');

      return group.addons.map((addon) => [
        group.name,
        group.minPick,
        group.maxPick,
        addon.name,
        toRupees(addon.pricePaise),
        offeredBy,
      ]);
    }),
  };
}

/** Combos are made in the combo editor, so this sheet is for reading only. */
async function combosSheet(
  tx: TTx,
  paths: Map<string, string>,
  prices: Map<string, IPrice[]> | null,
  withTranslations: boolean,
): Promise<ISheet> {
  const combos = await readCombos(tx);
  const translations = withTranslations
    ? await readTranslations(
        tx,
        TRANSLATION_ENTITY.item,
        combos.map((combo) => combo.id),
      )
    : null;
  const rates = new Map(
    (await tx.taxRate.findMany({ select: { id: true, rateBp: true } })).map(
      (rate) => [rate.id, rate.rateBp],
    ),
  );
  const sizeName = (dish: { itemName: string; variantName: string | null }) =>
    dish.variantName ? `${dish.itemName} (${dish.variantName})` : dish.itemName;

  // Like "Side (pick 0 to 2): Idli / Vada +30.00"
  const choice = (group: (typeof combos)[number]['choiceGroups'][number]) => {
    const picks =
      group.minPick === group.maxPick
        ? `${group.minPick}`
        : `${group.minPick} to ${group.maxPick}`;
    const options = group.options.map((option) => {
      const extra = option.extraPricePaise
        ? ` +${toRupees(option.extraPricePaise).toFixed(2)}`
        : '';

      return sizeName(option) + extra;
    });

    return `${group.name} (pick ${picks}): ${options.join(' / ')}`;
  };

  return {
    name: MENU_SHEET_NAMES.combos,
    columns: [
      { heading: COMBO_HEADINGS.code, width: 10, kind: 'text' },
      { heading: COMBO_HEADINGS.name, width: 32, kind: 'text' },
      { heading: COMBO_HEADINGS.category, width: 24 },
      { heading: COMBO_HEADINGS.gstPercent, width: 8 },
      { heading: COMBO_HEADINGS.price, width: 10, kind: 'money' },
      { heading: COMBO_HEADINGS.onSale, width: 10 },
      { heading: COMBO_HEADINGS.parts, width: 40 },
      { heading: COMBO_HEADINGS.choices, width: 50 },
      ...(prices ? [{ heading: COMBO_HEADINGS.branchPrices, width: 40 }] : []),
      // A combo has no description of its own, so only its name is translated
      ...(translations ? languageColumns([[COMBO_HEADINGS.name, 24]]) : []),
    ],
    rows: combos.map((combo) => [
      combo.code,
      combo.name,
      paths.get(combo.categoryId) ?? '',
      (rates.get(combo.taxRateId) ?? 0) / 100,
      toRupees(combo.pricePaise),
      combo.isOnSale ? 'Yes' : 'No',
      combo.fixedParts
        .map((part) => `${part.quantity} x ${sizeName(part)}`)
        .join(', '),
      combo.choiceGroups.map(choice).join('; '),
      ...(prices
        ? [
            (prices.get(combo.variantId) ?? [])
              .map((p) => `${p.branch}, ${p.orderType}: ${p.price.toFixed(2)}`)
              .join('; ') || null,
          ]
        : []),
      ...(translations
        ? languageCells(translations.get(combo.id), ['name'])
        : []),
    ]),
  };
}

/** What can be typed in the columns that take only certain words. */
async function helpSheet(
  tx: TTx,
  actor: IStaffContext,
  paths: Map<string, string>,
  branches: { name: string }[],
): Promise<ISheet> {
  const [stations, rates] = await Promise.all([
    tx.station.findMany({
      where: { branchId: actor.branchId, deletedAt: null },
      select: { name: true },
      orderBy: { name: 'asc' },
    }),
    tx.taxRate.findMany({
      where: { deletedAt: null },
      select: { rateBp: true },
      orderBy: { rateBp: 'asc' },
    }),
  ]);
  const lists = [
    FOOD_TYPES.map((type) => SHEET_FOOD_TYPES[type]),
    [...new Set(rates.map((rate) => rate.rateBp / 100))],
    stations.map((station) => station.name),
    [...paths.values()],
    [SHEET_ALL_BRANCHES, ...branches.map((b) => b.name)],
    [SHEET_ALL_ORDER_TYPES, ...Object.values(SHEET_ORDER_TYPES)],
  ];
  const length = Math.max(...lists.map((list) => list.length));

  return {
    name: MENU_SHEET_NAMES.help,
    columns: [
      { heading: DISH_HEADINGS.foodType, width: 14 },
      { heading: DISH_HEADINGS.gstPercent, width: 10 },
      { heading: DISH_HEADINGS.station, width: 20 },
      { heading: DISH_HEADINGS.category, width: 30 },
      { heading: PRICE_HEADINGS.branch, width: 24 },
      { heading: PRICE_HEADINGS.orderType, width: 18 },
    ],
    rows: Array.from({ length }, (_, row) =>
      lists.map((list) => list[row] ?? null),
    ),
  };
}

async function readBranches(tx: TTx, actor: IStaffContext) {
  const mine = await tx.branch.findFirstOrThrow({
    where: { id: actor.branchId },
    select: { businessId: true },
  });

  return tx.branch.findMany({
    where: { businessId: mine.businessId, deletedAt: null },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
}

/** The menu as an Excel file, with the parts that were ticked. */
export async function exportMenu(
  db: TDb,
  actor: IStaffContext,
  options: TMenuExportQuery,
): Promise<Buffer> {
  // One transaction, so a change made meanwhile cannot show in one sheet and not another
  const sheets = await runInTransaction(db, async (tx) => {
    const paths = await readCategoryPaths(tx);
    const dishes = await readDishes(tx, paths);
    const translations = options.translations
      ? await readTranslations(
          tx,
          TRANSLATION_ENTITY.item,
          dishes.map((d) => d.id),
        )
      : null;
    const prices = options.prices
      ? await readPrices(tx, await readBranches(tx, actor))
      : null;
    const result = [dishesSheet(dishes, translations)];

    if (options.variants) result.push(sizesSheet(dishes));
    if (prices) {
      result.push(pricesSheet(dishes, prices, options.variants));
    }
    if (options.variants) result.push(await addonsSheet(tx, dishes));

    result.push(await combosSheet(tx, paths, prices, options.translations));

    return result;
  });

  // Building the file is slow for a big menu, so it is done after the database is let go
  return writeWorkbook(sheets);
}

/** Rows left free in each part, for dishes the person adds. */
const SPARE_ROWS = 50;

/**
 * Splits the dishes so that each part can be uploaded on its own: a dish stays with its sizes and
 * prices, and a part has at most as many rows as one upload takes.
 */
function toParts(dishes: TDish[], prices: Map<string, IPrice[]>): TDish[][] {
  const parts: TDish[][] = [[]];
  let rows = 0;

  for (const dish of dishes) {
    const own = [dish.first, ...dish.others].reduce(
      (sum, size) => sum + (prices.get(size.id)?.length ?? 0),
      1 + dish.others.length,
    );

    if (rows + own > MAX_IMPORT_ROWS - SPARE_ROWS && parts.at(-1)!.length > 0) {
      parts.push([]);
      rows = 0;
    }

    parts.at(-1)!.push(dish);
    rows += own;
  }

  return parts;
}

/** The sheet to fill in: the current menu in the columns that import reads, and a Help sheet. */
export async function buildImportTemplate(
  db: TDb,
  actor: IStaffContext,
  part: number,
): Promise<{ file: Buffer; parts: number }> {
  const { sheets, parts } = await runInTransaction(db, async (tx) => {
    const paths = await readCategoryPaths(tx);
    const all = await readDishes(tx, paths);
    const branches = await readBranches(tx, actor);
    const prices = await readPrices(tx, branches);
    const split = toParts(all, prices);
    const dishes = split[part - 1];

    if (!dishes) {
      throw new AppError(
        400,
        'validation.failed',
        `The template has ${split.length} part(s).`,
      );
    }

    return {
      parts: split.length,
      sheets: [
        dishesSheet(dishes, null),
        sizesSheet(dishes),
        pricesSheet(dishes, prices, true),
        await helpSheet(tx, actor, paths, branches),
      ],
    };
  });

  return { file: await writeWorkbook(sheets), parts };
}
