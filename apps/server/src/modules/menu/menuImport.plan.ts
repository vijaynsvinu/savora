import {
  ALWAYS_SERVED,
  CATEGORY_PATH_SEPARATOR,
  DISH_HEADINGS,
  IMPORT_PRICE_CHANGE_FACTOR,
  IMPORT_PROBLEMS,
  IMPORT_WARNINGS,
  formatMoney,
  MAX_AMOUNT_PAISE,
  MAX_CATEGORY_DEPTH,
  MAX_IMPORT_ROWS,
  MAX_PRICE_OVERRIDES_PER_ITEM,
  MENU_SHEET_NAMES,
  newId,
  parseRupeesToPaise,
  resolveVariantPricePaise,
  PRICE_HEADINGS,
  saveMenuItemBodySchema,
  SHEET_ALL_BRANCHES,
  SHEET_ALL_ORDER_TYPES,
  SHEET_FOOD_TYPES,
  SHEET_LANGUAGES,
  SHEET_ORDER_TYPES,
  shortCodeSchema,
  SIZE_HEADINGS,
  type IImportProblem,
  type IImportRow,
  type IImportWarning,
  type TImportWarningCode,
  type IStaffContext,
  type TFoodType,
  type TImportProblemCode,
  type TMenuLanguage,
  type TMenuTranslationField,
  type TOrderType,
  type TPriceOverride,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { IReadCell, IReadSheet, IWantedSheet } from '../../lib/excel';
import type { TTx } from '../../lib/transaction';
import { readTranslations, TRANSLATION_ENTITY } from './translations';

// What a filled menu sheet would change. It only reads: the check shows the answer, and the apply
// step works it out again inside its own transaction and then writes it.
//
// The rule that keeps an untouched template from changing anything (decision 112): a cell that still
// says what the export would write leaves the field alone.

const TRANSLATED_HEADINGS = Object.values(SHEET_LANGUAGES).flatMap(
  (language) => [
    `${DISH_HEADINGS.name} (${language})`,
    `${DISH_HEADINGS.description} (${language})`,
  ],
);

const DISHES: IWantedSheet = {
  maxRows: MAX_IMPORT_ROWS,
  headings: [...Object.values(DISH_HEADINGS), ...TRANSLATED_HEADINGS],
};

/** Which sheets are read, and what of them: the dishes, their sizes and prices. */
export function wantedSheet(
  sheetName: string,
  allNames: string[],
): IWantedSheet | null {
  const is = (a: string, b: string) =>
    a.trim().toLowerCase() === b.toLowerCase();

  // The only sheet of a file holds the dishes, whatever it is called
  if (allNames.length === 1) return DISHES;

  if (is(sheetName, MENU_SHEET_NAMES.sizes)) {
    return {
      maxRows: MAX_IMPORT_ROWS,
      headings: Object.values(SIZE_HEADINGS),
    };
  }

  if (is(sheetName, MENU_SHEET_NAMES.prices)) {
    return {
      maxRows: MAX_IMPORT_ROWS,
      headings: Object.values(PRICE_HEADINGS),
    };
  }

  // A person's own list is the first sheet, when no sheet is named Dishes
  const hasDishes = allNames.some((n) => is(n, MENU_SHEET_NAMES.dishes));
  const isDishes = hasDishes
    ? is(sheetName, MENU_SHEET_NAMES.dishes)
    : sheetName === allNames[0];

  return isDishes ? DISHES : null;
}

/** Where on the sheet something came from, to point the person at it. */
interface ISource {
  sheet: string;
  row: number;
}

export interface IPlannedSize {
  id: string;
  name: string;
  pricePaise: number;
  isDefault: boolean;
  sortOrder: number;
}

export interface IPlannedPrice {
  /** Empty for a price that does not exist yet. */
  id: string | null;
  variantId: string;
  branchId: string | null;
  orderType: TOrderType | null;
  pricePaise: number;
  before: number | null;
  /** What is charged now for this size and order type. */
  compareTo: number;
  /** Which price this is, in words. */
  label: string;
  source: ISource;
}

export interface IPlannedTranslation {
  language: TMenuLanguage;
  field: TMenuTranslationField;
  value: string;
  before: string | null;
}

export interface IPlannedDish {
  id: string;
  isNew: boolean;
  /** The row each changed size was read from, by size id. */
  sizeSources: Map<string, ISource>;
  /** `categoryId` is empty while the category is one the import still has to make. */
  data: {
    code: string;
    name: string;
    description: string | null;
    foodType: TFoodType;
    taxRateId: string;
    stationId: string;
    categoryId: string;
  };
  /** The path of the category to make. */
  newCategory: string[] | null;
  /** True when the dish's own row in the database changes. */
  dataChanged: boolean;
  /** True when its food type or station changes, which its combos take from it. */
  combosAffected: boolean;
  newSizes: IPlannedSize[];
  changedSizes: IPlannedSize[];
  prices: IPlannedPrice[];
  translations: IPlannedTranslation[];
  /** What the audit row keeps of the dish as it was. */
  before: {
    code: string;
    name: string;
    description: string | null;
    categoryId: string;
    foodType: string;
    taxRateId: string;
    stationId: string;
    variants: IPlannedSize[];
  } | null;
}

export interface IImportPlan {
  dishes: IPlannedDish[];
  ready: IImportRow[];
  warnings: IImportWarning[];
  unchanged: number;
  skipped: number;
  /** Paths of the categories to make, parents before children. */
  newCategories: string[][];
  problems: IImportProblem[];
}

// ---- Reading the sheets ----

interface ISheetRow {
  sheet: string;
  row: number;
  cell: (heading: string) => IReadCell;
  /** True when any cell holds a date or an error. */
  isUnreadable: boolean;
}

const EMPTY: IReadCell = {
  value: null,
  isPercent: false,
  isUnreadable: false,
};

const lower = (text: string) => text.trim().toLowerCase();

function toRows(sheet: IReadSheet | undefined): ISheetRow[] {
  if (!sheet) return [];

  const columns = new Map(sheet.headings.map((h, i) => [lower(h), i]));

  return sheet.rows.map(({ row, cells }) => ({
    sheet: sheet.name,
    row,
    isUnreadable: cells.some((c) => c.isUnreadable),
    cell: (heading) => cells[columns.get(lower(heading)) ?? -1] ?? EMPTY,
  }));
}

/** The words in a cell, or null when it is empty. */
function text(row: ISheetRow, heading: string): string | null {
  const { value } = row.cell(heading);

  return value === null ? null : String(value).replaceAll('\r\n', '\n').trim();
}

/** The sheet with the dishes: the one named Dishes, or else the first, as a person's own list is. */
function findDishesSheet(sheets: IReadSheet[]): IReadSheet {
  const sheet =
    sheets.find((s) => lower(s.name) === lower(MENU_SHEET_NAMES.dishes)) ??
    sheets[0];
  const headings = new Set((sheet?.headings ?? []).map(lower));
  const needed = [
    DISH_HEADINGS.name,
    DISH_HEADINGS.category,
    DISH_HEADINGS.price,
  ];

  if (!sheet || needed.some((h) => !headings.has(lower(h)))) {
    throw new AppError(
      400,
      'import.missing_columns',
      'The sheet needs columns headed Name, Category and Price.',
    );
  }

  return sheet;
}

/** A price cell as paise: a number of rupees, or words like "₹1,200.50". */
function toPaise(cell: IReadCell): number | null {
  const { value } = cell;

  if (value === null) return null;

  if (typeof value === 'string') {
    const paise = parseRupeesToPaise(value);

    return paise !== null && paise <= MAX_AMOUNT_PAISE ? paise : null;
  }

  const paise = Math.round(value * 100);
  // A formula can leave 241.99999999999997; a third decimal is a typing mistake
  const isWholePaise = Math.abs(value * 100 - paise) < 0.000001;

  return isWholePaise && paise >= 0 && paise <= MAX_AMOUNT_PAISE ? paise : null;
}

/** A GST cell as basis points: 5, "5%", or a cell formatted as a percent. */
function toRateBp(cell: IReadCell): number | null {
  const { value, isPercent } = cell;

  if (value === null) return null;

  const percent =
    typeof value === 'number'
      ? value * (isPercent ? 100 : 1)
      : Number(value.replace('%', '').trim() || Number.NaN);
  const bp = Math.round(percent * 100);

  return Number.isFinite(bp) ? bp : null;
}

const findByWord = <T extends string>(
  words: Record<T, string>,
  cell: string,
): T | null =>
  (Object.keys(words) as T[]).find(
    (key) => lower(words[key]) === lower(cell),
  ) ?? null;

// ---- The menu as it is ----

async function readCurrent(tx: TTx, actor: IStaffContext) {
  const mine = await tx.branch.findFirstOrThrow({
    where: { id: actor.branchId },
    select: { businessId: true },
  });
  const [categories, items, taxRates, stations, branches, overrides] =
    await Promise.all([
      tx.category.findMany({
        where: { deletedAt: null },
        select: { id: true, parentId: true, name: true },
      }),
      tx.menuItem.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          categoryId: true,
          foodType: true,
          isCombo: true,
          taxRateId: true,
          stationId: true,
          taxRate: { select: { rateBp: true } },
          station: { select: { name: true } },
          variants: {
            where: { deletedAt: null },
            select: {
              id: true,
              name: true,
              pricePaise: true,
              isDefault: true,
              sortOrder: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          },
        },
      }),
      tx.taxRate.findMany({
        where: { deletedAt: null },
        select: { id: true, rateBp: true },
      }),
      tx.station.findMany({
        where: { branchId: actor.branchId, deletedAt: null },
        select: { id: true, name: true },
      }),
      tx.branch.findMany({
        where: { businessId: mine.businessId, deletedAt: null },
        select: { id: true, name: true },
      }),
      tx.priceOverride.findMany({
        where: { deletedAt: null, variant: { deletedAt: null } },
        select: {
          id: true,
          variantId: true,
          branchId: true,
          orderType: true,
          pricePaise: true,
        },
      }),
    ]);
  const translations = await readTranslations(
    tx,
    TRANSLATION_ENTITY.item,
    items.map((item) => item.id),
  );

  return {
    categories,
    items,
    taxRates,
    stations,
    branches,
    overrides,
    translations,
  };
}

type TCurrent = Awaited<ReturnType<typeof readCurrent>>;
type TItem = TCurrent['items'][number];

/** Every category's path as the export writes it. */
function toPaths(categories: TCurrent['categories']): Map<string, string> {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const pathOf = (id: string): string => {
    const category = byId.get(id);

    if (!category) return '';

    return category.parentId
      ? pathOf(category.parentId) + CATEGORY_PATH_SEPARATOR + category.name
      : category.name;
  };

  return new Map(categories.map((c) => [c.id, pathOf(c.id)]));
}

type TCategoryChoice =
  | { id: string }
  | { path: string[] }
  | { code: 'bad_category' | 'unclear_category' };

/** The category a path names: an existing one, or the path to make. */
function findCategory(
  current: TCurrent,
  paths: Map<string, string>,
  cell: string,
): TCategoryChoice {
  const whole = current.categories.filter(
    (c) => lower(paths.get(c.id)!) === lower(cell),
  );

  if (whole.length === 1) return { id: whole[0]!.id };
  if (whole.length > 1) return { code: 'unclear_category' };

  const names = cell.split(CATEGORY_PATH_SEPARATOR.trim()).map((n) => n.trim());

  if (
    names.length > MAX_CATEGORY_DEPTH ||
    names.some((name) => name.length === 0 || name.length > 60)
  ) {
    return { code: 'bad_category' };
  }

  let parentId: string | null = null;

  for (const [index, name] of names.entries()) {
    const found: TCurrent['categories'] = current.categories.filter(
      (c) => c.parentId === parentId && lower(c.name) === lower(name),
    );

    if (found.length > 1) return { code: 'unclear_category' };

    if (found.length === 0) {
      // The names that exist keep their spelling, the rest are made as typed
      const existing = names.slice(0, index);

      return { path: [...existing, ...names.slice(index)] };
    }

    parentId = found[0]!.id;
  }

  return { id: parentId! };
}

/** A short code for a new dish that was given none: its first letters, then a number if taken. */
function makeCode(name: string, taken: Set<string>): string {
  const words = name.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
  const initials =
    words.length > 1
      ? words.map((word) => word[0]).join('')
      : (words[0] ?? '').slice(0, 3);
  const base = initials.slice(0, 4) || 'D';
  let code = base;

  for (let n = 2; taken.has(code); n += 1) code = `${base}${n}`;

  return code;
}

// ---- One dish ----

interface IContext {
  actor: IStaffContext;
  current: TCurrent;
  paths: Map<string, string>;
  takenCodes: Set<string>;
  add: (row: ISheetRow, code: TImportProblemCode, value?: string) => void;
  hasProblem: (row: ISheetRow) => boolean;
}

/** A dish's rows: its own on the Dishes sheet, and those on the other sheets with its code. */
interface IDishRows {
  dish: ISheetRow;
  sizes: ISheetRow[];
  prices: ISheetRow[];
  item: TItem | null;
  code: string | null;
}

function planBasics(context: IContext, { dish, item, code }: IDishRows) {
  const { current, paths, add } = context;
  const name = text(dish, DISH_HEADINGS.name) ?? item?.name ?? null;

  if (!name) add(dish, 'missing_name');

  // Category
  let categoryId = item?.categoryId ?? '';
  let newCategory: string[] | null = null;
  const categoryCell = text(dish, DISH_HEADINGS.category);

  if (!categoryCell) {
    if (!item) add(dish, 'missing_category');
  } else if (!item || categoryCell !== paths.get(item.categoryId)) {
    const choice = findCategory(current, paths, categoryCell);

    if ('code' in choice) add(dish, choice.code, categoryCell);
    else if ('path' in choice) newCategory = choice.path;

    categoryId = 'id' in choice ? choice.id : '';
  }

  // Food type: never guessed, a wrong veg mark matters
  let foodType = (item?.foodType ?? 'veg') as TFoodType;
  const foodCell = text(dish, DISH_HEADINGS.foodType);

  if (foodCell) {
    const found = findByWord(SHEET_FOOD_TYPES, foodCell);

    if (found) foodType = found;
    else add(dish, 'bad_food_type', foodCell);
  } else if (!item) {
    add(dish, 'missing_food_type');
  }

  // GST rate. Empty is fine for a new dish only when there is just one to pick
  let taxRateId = item?.taxRateId ?? '';
  const gstCell = dish.cell(DISH_HEADINGS.gstPercent);

  if (gstCell.value !== null) {
    const bp = toRateBp(gstCell);

    if (!item || bp !== item.taxRate.rateBp) {
      const rates = current.taxRates.filter((r) => r.rateBp === bp);

      if (rates.length === 1) taxRateId = rates[0]!.id;
      else add(dish, 'bad_gst', String(gstCell.value));
    }
  } else if (!item) {
    if (current.taxRates.length === 1) taxRateId = current.taxRates[0]!.id;
    else add(dish, 'missing_gst');
  }

  // Station, the same way
  let stationId = item?.stationId ?? '';
  const stationCell = text(dish, DISH_HEADINGS.station);

  if (stationCell) {
    if (!item || stationCell !== item.station.name) {
      const found = current.stations.filter(
        (s) => lower(s.name) === lower(stationCell),
      );

      if (found.length === 1) stationId = found[0]!.id;
      else add(dish, 'unknown_station', stationCell);
    }
  } else if (!item) {
    if (current.stations.length === 1) stationId = current.stations[0]!.id;
    else add(dish, 'missing_station');
  }

  return {
    data: {
      code: code ?? (name ? makeCode(name, context.takenCodes) : ''),
      name: name ?? '',
      // An empty cell keeps the description: the sheet cannot clear one
      description:
        text(dish, DISH_HEADINGS.description) ?? item?.description ?? null,
      foodType,
      taxRateId,
      stationId,
      categoryId,
    },
    newCategory,
  };
}

/** The dish's sizes as they will be. Sizes that the sheet leaves out stay as they are. */
function planSizes(
  context: IContext,
  { dish, sizes, item }: IDishRows,
  sources: Map<string, ISource>,
) {
  const { add } = context;
  const all: IPlannedSize[] = (item?.variants ?? []).map((v) => ({ ...v }));
  const oldFirst = all.find((v) => v.isDefault) ?? all[0];
  const named = (name: string) =>
    all.find((v) => lower(v.name) === lower(name));
  const nextOrder = () => Math.max(-1, ...all.map((v) => v.sortOrder)) + 1;
  const firstName =
    text(dish, DISH_HEADINGS.size) ?? oldFirst?.name ?? 'Regular';
  const firstPrice = toPaise(dish.cell(DISH_HEADINGS.price));
  const priceCell = dish.cell(DISH_HEADINGS.price);

  if (priceCell.value === null) add(dish, 'missing_price');
  else if (firstPrice === null) add(dish, 'bad_price', String(priceCell.value));

  // The size on the dish's row: one it has by that name, else the first size under a new name
  let first = named(firstName) ?? oldFirst;

  if (!first) {
    first = {
      id: newId(),
      name: firstName,
      pricePaise: 0,
      isDefault: true,
      sortOrder: 0,
    };
    all.push(first);
  }

  for (const size of all) size.isDefault = size === first;

  first.name = firstName;
  first.pricePaise = firstPrice ?? first.pricePaise;
  sources.set(first.id, dish);

  const seen = new Set([lower(firstName)]);

  for (const row of sizes) {
    const name = text(row, SIZE_HEADINGS.size);
    const cell = row.cell(SIZE_HEADINGS.price);
    const price = toPaise(cell);

    if (!name) add(row, 'missing_size');
    else if (seen.has(lower(name))) add(row, 'repeated_row');

    if (cell.value === null) add(row, 'missing_price');
    else if (price === null) add(row, 'bad_price', String(cell.value));

    if (!name || seen.has(lower(name)) || price === null) continue;

    seen.add(lower(name));

    const size = named(name);

    if (size) {
      size.pricePaise = price;
      sources.set(size.id, row);
    } else {
      all.push({
        id: newId(),
        name,
        pricePaise: price,
        isDefault: false,
        sortOrder: nextOrder(),
      });
    }
  }

  return all;
}

/** The branch and order type prices that the sheet adds or changes. */
function planPrices(
  context: IContext,
  { prices, item }: IDishRows,
  sizes: IPlannedSize[],
): IPlannedPrice[] {
  const { actor, current, add } = context;
  const scope = actor.permissions.includes('branch.all')
    ? null
    : actor.branchId;
  const seen = new Set<string>();
  const changes: IPlannedPrice[] = [];

  for (const row of prices) {
    const sizeName = text(row, PRICE_HEADINGS.size);
    const branchCell = text(row, PRICE_HEADINGS.branch) ?? SHEET_ALL_BRANCHES;
    const typeCell =
      text(row, PRICE_HEADINGS.orderType) ?? SHEET_ALL_ORDER_TYPES;
    const cell = row.cell(PRICE_HEADINGS.price);
    const price = toPaise(cell);
    const size = sizeName
      ? sizes.find((v) => lower(v.name) === lower(sizeName))
      : undefined;
    const isAllBranches = lower(branchCell) === lower(SHEET_ALL_BRANCHES);
    const isAllTypes = lower(typeCell) === lower(SHEET_ALL_ORDER_TYPES);
    const branches = current.branches.filter(
      (b) => lower(b.name) === lower(branchCell),
    );
    const branchId = isAllBranches ? null : (branches[0]?.id ?? null);
    const orderType = isAllTypes
      ? null
      : findByWord(SHEET_ORDER_TYPES, typeCell);

    if (!sizeName) add(row, 'missing_size');
    else if (!size) add(row, 'unknown_size', sizeName);

    if (cell.value === null) add(row, 'missing_price');
    else if (price === null) add(row, 'bad_price', String(cell.value));

    if (!isAllBranches && branches.length !== 1) {
      add(row, 'unknown_branch', branchCell);
      continue;
    }

    if (!isAllTypes && !orderType) {
      add(row, 'bad_order_type', typeCell);
      continue;
    }

    if (isAllBranches && isAllTypes) {
      add(row, 'price_for_all');
      continue;
    }

    if (!size || price === null) continue;

    const key = `${size.id}|${branchId}|${orderType}`;

    if (seen.has(key)) {
      add(row, 'repeated_row');
      continue;
    }

    seen.add(key);

    const stored = current.overrides.find(
      (o) =>
        o.variantId === size.id &&
        o.branchId === branchId &&
        o.orderType === orderType,
    );

    if (stored?.pricePaise === price) continue;

    // Decision 94: only the owner sets another branch's price, or one for every branch
    if (scope && branchId !== scope) {
      add(row, 'not_your_branch');
      continue;
    }

    // What billing charges today. A size the dish does not have yet has only
    // the price this sheet gives it.
    const before = item?.variants.find((v) => v.id === size.id);
    const chargedNow = resolveVariantPricePaise(
      before ?? size,
      current.overrides as TPriceOverride[],
      // Empty and null match no stored price of their own, only the wider ones
      { branchId: branchId ?? '', orderType: orderType as TOrderType },
    );

    changes.push({
      id: stored?.id ?? null,
      variantId: size.id,
      branchId,
      orderType,
      pricePaise: price,
      before: stored?.pricePaise ?? null,
      compareTo: chargedNow,
      label: [
        orderType ? SHEET_ORDER_TYPES[orderType] : SHEET_ALL_ORDER_TYPES,
        isAllBranches ? SHEET_ALL_BRANCHES : branches[0]!.name,
        `size ${size.name}`,
      ].join(', '),
      source: { sheet: row.sheet, row: row.row },
    });
  }

  return changes;
}

const LANGUAGES = Object.keys(SHEET_LANGUAGES) as Exclude<
  TMenuLanguage,
  'en'
>[];

/** Names and descriptions in other languages that the sheet adds or changes. Empty keeps. */
function planTranslations(
  context: IContext,
  { dish, item }: IDishRows,
): IPlannedTranslation[] {
  const stored = item ? (context.current.translations.get(item.id) ?? []) : [];
  const changes: IPlannedTranslation[] = [];

  for (const language of LANGUAGES) {
    for (const field of ['name', 'description'] as const) {
      const heading = `${DISH_HEADINGS[field]} (${SHEET_LANGUAGES[language]})`;
      const value = text(dish, heading);
      const before = stored.find(
        (t) => t.language === language && t.field === field,
      );

      if (value && value !== before?.value) {
        changes.push({
          language,
          field,
          value,
          before: before?.value ?? null,
        });
      }
    }
  }

  return changes;
}

const FIELD_WORDS: Record<string, string> = {
  name: 'The name',
  description: 'The description',
  variants: 'The sizes',
  translations: 'A name in another language',
  code: 'The code',
};

/** The limits of the item editor hold for a sheet too: the same schema checks the dish. */
function findLimitProblem(
  context: IContext,
  dish: IPlannedDish,
  sizes: IPlannedSize[],
): string | null {
  const stored = dish.isNew
    ? []
    : (context.current.translations.get(dish.id) ?? []);
  const translations = new Map(
    [...stored, ...dish.translations].map((t) => [
      `${t.language}:${t.field}`,
      t,
    ]),
  );
  const result = saveMenuItemBodySchema.safeParse({
    id: dish.id,
    ...dish.data,
    categoryId: dish.data.categoryId || newId(),
    serving: ALWAYS_SERVED,
    variants: sizes.map(({ id, name, pricePaise, isDefault }) => ({
      id,
      name,
      pricePaise,
      isDefault,
    })),
    translations: [...translations.values()],
  });

  if (result.success) return null;

  const issue = result.error.issues[0]!;
  const field = String(issue.path[0] ?? '');

  return `${FIELD_WORDS[field] ?? field}: ${issue.message}`;
}

function planDish(context: IContext, rows: IDishRows): IPlannedDish {
  const { item } = rows;
  const { data, newCategory } = planBasics(context, rows);
  const sizeSources = new Map<string, ISource>();
  const sizes = planSizes(context, rows, sizeSources);
  const stored = new Map((item?.variants ?? []).map((v) => [v.id, v]));
  const changedSizes = sizes.filter((size) => {
    const before = stored.get(size.id);

    return (
      before !== undefined &&
      (before.name !== size.name ||
        before.pricePaise !== size.pricePaise ||
        before.isDefault !== size.isDefault)
    );
  });
  const dataChanged =
    !item ||
    newCategory !== null ||
    (Object.keys(data) as (keyof typeof data)[]).some(
      (key) => data[key] !== item[key],
    );
  const dish: IPlannedDish = {
    id: item?.id ?? newId(),
    isNew: !item,
    data,
    newCategory,
    dataChanged,
    combosAffected:
      !!item &&
      (data.foodType !== item.foodType || data.stationId !== item.stationId),
    newSizes: sizes.filter((size) => !stored.has(size.id)),
    changedSizes,
    sizeSources,
    prices: planPrices(context, rows, sizes),
    translations: planTranslations(context, rows),
    before: item
      ? {
          code: item.code,
          name: item.name,
          description: item.description,
          categoryId: item.categoryId,
          foodType: item.foodType,
          taxRateId: item.taxRateId,
          stationId: item.stationId,
          variants: item.variants,
        }
      : null,
  };
  // A row that already has a problem would only get a second, less clear one
  const limit = context.hasProblem(rows.dish)
    ? null
    : findLimitProblem(context, dish, sizes);

  if (limit) context.add(rows.dish, 'invalid', limit);

  const sizeIds = new Set(sizes.map((size) => size.id));
  // A removed branch's prices are not in the sheet, so they do not count against the row
  const live = new Set(context.current.branches.map((b) => b.id));
  const added = dish.prices.filter((price) => !price.id).length;
  const priceCount =
    context.current.overrides.filter(
      (o) => sizeIds.has(o.variantId) && (!o.branchId || live.has(o.branchId)),
    ).length + added;

  // Only a sheet that adds a price can be over the limit because of the sheet
  if (added > 0 && priceCount > MAX_PRICE_OVERRIDES_PER_ITEM) {
    context.add(
      rows.dish,
      'too_many_prices',
      String(MAX_PRICE_OVERRIDES_PER_ITEM),
    );
  }

  return dish;
}

export function isChanged(dish: IPlannedDish): boolean {
  return (
    dish.dataChanged ||
    dish.newSizes.length > 0 ||
    dish.changedSizes.length > 0 ||
    dish.prices.length > 0 ||
    dish.translations.length > 0
  );
}

// ---- Warnings ----

/** True when a price at least doubles or halves. */
const isBigChange = (before: number, after: number) =>
  before !== after &&
  (after >= before * IMPORT_PRICE_CHANGE_FACTOR ||
    after * IMPORT_PRICE_CHANGE_FACTOR <= before);

interface IFound {
  code: TImportWarningCode;
  value: string;
  /** The row to look at, when it is not the dish's own. */
  source?: ISource;
}

/** What the person should look at on a dish that is going to be imported. */
function warningsOf(dish: IPlannedDish): IFound[] {
  const found: IFound[] = [];
  const stored = new Map(dish.before?.variants.map((v) => [v.id, v]));
  const change = (before: number, after: number) =>
    `${formatMoney(before)} to ${formatMoney(after)}`;

  if (dish.newCategory) {
    found.push({
      code: 'new_category',
      value: dish.newCategory.join(CATEGORY_PATH_SEPARATOR),
    });
  }

  if (dish.before && dish.before.foodType !== dish.data.foodType) {
    const word = (type: string) => SHEET_FOOD_TYPES[type as TFoodType];

    found.push({
      code: 'food_type_change',
      value: `${word(dish.before.foodType)} to ${word(dish.data.foodType)}`,
    });
  }

  for (const size of dish.changedSizes) {
    const old = stored.get(size.id)!;

    if (old.name !== size.name) {
      found.push({
        code: 'size_renamed',
        value: `${old.name} to ${size.name}`,
      });
    }

    if (isBigChange(old.pricePaise, size.pricePaise)) {
      found.push({
        code: 'price_change',
        value: `${change(old.pricePaise, size.pricePaise)} (size ${size.name})`,
        source: dish.sizeSources.get(size.id),
      });
    }
  }

  for (const price of dish.prices) {
    if (isBigChange(price.compareTo, price.pricePaise)) {
      found.push({
        code: 'price_change',
        value: `${change(price.compareTo, price.pricePaise)} (${price.label})`,
        source: price.source,
      });
    }
  }

  return found;
}

// ---- The whole sheet ----

/** Works out what the sheets would change, and what is wrong with them. */
export async function planImport(
  tx: TTx,
  actor: IStaffContext,
  sheets: IReadSheet[],
): Promise<IImportPlan> {
  const dishSheet = findDishesSheet(sheets);
  const dishRows = toRows(dishSheet);
  // A lone sheet called Sizes or Prices is the dishes, and is not read a second time
  const named = (name: string) =>
    sheets.find((s) => s !== dishSheet && lower(s.name) === lower(name));
  const sizeRows = toRows(named(MENU_SHEET_NAMES.sizes));
  const priceRows = toRows(named(MENU_SHEET_NAMES.prices));
  const current = await readCurrent(tx, actor);
  const paths = toPaths(current.categories);
  const problems: IImportProblem[] = [];
  // Names each row by its dish, for the person reading the problems
  const labels = new Map<ISheetRow, string>();
  const bad = new Set<ISheetRow>();
  const context: IContext = {
    actor,
    current,
    paths,
    takenCodes: new Set(current.items.map((item) => item.code)),
    hasProblem: (row) => bad.has(row),
    add: (row, code, value = '') => {
      bad.add(row);
      problems.push({
        sheet: row.sheet,
        row: row.row,
        item: (labels.get(row) ?? '').slice(0, 100),
        code,
        message: IMPORT_PROBLEMS[code].replace('{value}', () =>
          value.slice(0, 100),
        ),
      });
    },
  };

  for (const row of dishRows) {
    labels.set(
      row,
      text(row, DISH_HEADINGS.name) ?? text(row, DISH_HEADINGS.code) ?? '',
    );
  }

  const codeOf = (row: ISheetRow) =>
    text(row, DISH_HEADINGS.code)?.toUpperCase() ?? null;
  const groupByCode = (rows: ISheetRow[]) => {
    const groups = new Map<string, ISheetRow[]>();

    for (const row of rows) {
      const code = codeOf(row) ?? '';

      labels.set(row, code);
      groups.set(code, [...(groups.get(code) ?? []), row]);
    }

    return groups;
  };
  const sizesByCode = groupByCode(sizeRows);
  const pricesByCode = groupByCode(priceRows);
  const counts = new Map<string, number>();

  for (const row of dishRows) {
    const code = codeOf(row);

    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  }

  const nameCounts = new Map<string, number>();

  for (const row of dishRows) {
    const name = lower(text(row, DISH_HEADINGS.name) ?? '');

    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }

  // Codes typed on the sheet are not given out to the rows that have none
  for (const code of counts.keys()) context.takenCodes.add(code);

  for (const [code, rows] of [...sizesByCode, ...pricesByCode]) {
    if (counts.has(code)) continue;

    for (const row of rows) context.add(row, 'unknown_code', code);
  }

  const byCode = new Map(current.items.map((item) => [item.code, item]));
  const dishes: IPlannedDish[] = [];
  const ready: IImportRow[] = [];
  const warnings: IImportWarning[] = [];
  const newCategories = new Map<string, string[]>();
  let unchanged = 0;
  // Sizes and prices under a code that no dish has are left out too, so they count
  let skipped = new Set(
    [...sizesByCode.keys(), ...pricesByCode.keys()].filter(
      (code) => !counts.has(code),
    ),
  ).size;

  for (const row of dishRows) {
    const code = codeOf(row);
    const item = code ? (byCode.get(code) ?? null) : null;
    const rows: IDishRows = {
      dish: row,
      code,
      item,
      sizes: (code && sizesByCode.get(code)) || [],
      prices: (code && pricesByCode.get(code)) || [],
    };
    const all = [row, ...rows.sizes, ...rows.prices];
    for (const r of all.filter((r) => r.isUnreadable)) {
      context.add(r, 'unreadable_cell');
    }

    if (code && !shortCodeSchema.safeParse(code).success) {
      context.add(row, 'bad_code', code);
    } else if (code && counts.get(code)! > 1) {
      context.add(row, 'repeated_code', code);
    } else if (item?.isCombo) {
      context.add(row, 'combo_code', item.code);
    } else {
      const name = text(row, DISH_HEADINGS.name);

      // Without a code a second upload would add the dish again
      if (
        !code &&
        name &&
        current.items.some((i) => lower(i.name) === lower(name))
      ) {
        context.add(row, 'code_needed', name);
      }

      // The same dish listed twice with no code would be added twice
      if (
        !code &&
        name &&
        !context.hasProblem(row) &&
        nameCounts.get(lower(name))! > 1
      ) {
        context.add(row, 'repeated_name', name);
      }

      const dish = planDish(context, rows);

      if (!all.some((r) => bad.has(r))) {
        context.takenCodes.add(dish.data.code);

        if (!isChanged(dish)) {
          unchanged += 1;
          continue;
        }

        const path = dish.newCategory;

        // A parent is added before its child, and each only once
        for (let depth = 1; path && depth <= path.length; depth += 1) {
          const part = path.slice(0, depth);

          newCategories.set(part.map(lower).join('>'), part);
        }

        dishes.push(dish);

        const line: IImportRow = {
          sheet: row.sheet,
          row: row.row,
          item: dish.data.name.slice(0, 100),
          action: dish.isNew ? 'new' : 'update',
        };
        const found = warningsOf(dish);

        if (found.length === 0) ready.push(line);

        for (const { code: warning, value, source } of found) {
          warnings.push({
            ...line,
            sheet: source?.sheet ?? line.sheet,
            row: source?.row ?? line.row,
            code: warning,
            message: IMPORT_WARNINGS[warning].replace('{value}', () => value),
          });
        }

        continue;
      }
    }

    skipped += 1;
  }

  // The parts of a new path that already exist are not made again. They are looked for level by
  // level, as a category's own name may hold the ">" of a path
  const exists = (path: string[]) => {
    let parentId: string | null = null;

    for (const name of path) {
      const found: TCurrent['categories'][number] | undefined =
        current.categories.find(
          (c) => c.parentId === parentId && lower(c.name) === lower(name),
        );

      if (!found) return false;

      parentId = found.id;
    }

    return true;
  };

  return {
    dishes,
    ready,
    warnings,
    unchanged,
    skipped,
    newCategories: [...newCategories.values()].filter((path) => !exists(path)),
    problems: problems.sort(
      (a, b) => a.sheet.localeCompare(b.sheet) || a.row - b.row,
    ),
  };
}
