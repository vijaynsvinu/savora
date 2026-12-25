import { z } from 'zod';

import type { TMenuLanguage } from './menu';
import type { TFoodType } from './schemas/menu';
import type { TOrderType } from './status';

// The sheets of the menu export and of the import template
// (docs/specs/menu-import-export.md). Import finds a column by its heading, so the headings and the
// words in the cells are part of the file format: they stay in English in every language.

export const MENU_SHEET_NAMES = {
  dishes: 'Dishes',
  sizes: 'Sizes',
  prices: 'Prices',
  addons: 'Add-ons',
  combos: 'Combos',
  help: 'Help',
} as const;

/** One row for each dish. `size` and `price` are those of the size shown first. */
export const DISH_HEADINGS = {
  code: 'Code',
  name: 'Name',
  category: 'Category',
  foodType: 'Food type',
  gstPercent: 'GST %',
  station: 'Station',
  size: 'Size',
  price: 'Price',
  description: 'Description',
} as const;

/** The other sizes of a dish, one row each. */
export const SIZE_HEADINGS = {
  code: 'Code',
  size: 'Size',
  price: 'Price',
} as const;

/** A price for one branch, one order type, or both. */
export const PRICE_HEADINGS = {
  code: 'Code',
  size: 'Size',
  branch: 'Branch',
  orderType: 'Order type',
  price: 'Price',
} as const;

export const ADDON_HEADINGS = {
  group: 'Group',
  minPick: 'Pick at least',
  maxPick: 'Pick at most',
  addon: 'Add-on',
  price: 'Price',
  dishes: 'Offered by',
} as const;

export const COMBO_HEADINGS = {
  code: 'Code',
  name: 'Name',
  category: 'Category',
  gstPercent: 'GST %',
  price: 'Price',
  onSale: 'On sale',
  parts: 'Always included',
  choices: 'Choices',
  branchPrices: 'Branch and order type prices',
} as const;

export const SHEET_FOOD_TYPES: Record<TFoodType, string> = {
  veg: 'Veg',
  non_veg: 'Non-veg',
  egg: 'Egg',
};

export const SHEET_ORDER_TYPES: Record<TOrderType, string> = {
  table: 'Table',
  token: 'Token',
  parcel: 'Parcel',
  delivery: 'Delivery',
};

export const SHEET_LANGUAGES: Record<Exclude<TMenuLanguage, 'en'>, string> = {
  kn: 'Kannada',
  hi: 'Hindi',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  mr: 'Marathi',
  bn: 'Bengali',
  gu: 'Gujarati',
};

/** In the Prices sheet, for a price that is not for one branch or one order type. */
export const SHEET_ALL_BRANCHES = 'All branches';
export const SHEET_ALL_ORDER_TYPES = 'All order types';

/** A category under another is written with its path, like "Tiffin > Dosa". */
export const CATEGORY_PATH_SEPARATOR = ' > ';

/** The export's tick boxes. In a query they arrive as `true` or `false`. */
export const menuExportQuerySchema = z.object({
  /** The other sizes and the add-ons. */
  variants: z.stringbool().default(true),
  /** Branch and order type prices. */
  prices: z.stringbool().default(true),
  /** Names and descriptions in the other languages. */
  translations: z.stringbool().default(false),
});

export type TMenuExportQuery = z.infer<typeof menuExportQuerySchema>;

/** Which part of the import template to download. A short menu has only part 1. */
export const menuTemplateQuerySchema = z.object({
  part: z.coerce.number().int().min(1).default(1),
});
