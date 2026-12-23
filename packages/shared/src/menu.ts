import { z } from 'zod';

import { uuidSchema } from './ids';
import { orderTypeSchema, type TOrderType } from './status';
import {
  categorySchema,
  foodTypeSchema,
  itemVariantSchema,
  menuItemSchema,
  type TFoodType,
} from './schemas/menu';
import { amountPaiseSchema, shortCodeSchema } from './schemas/limits';

// The menu API: the bodies the menu screens send and the answers they get
// (docs/specs/menu-items-and-categories.md).

/**
 * The languages a dish can be named in (decision 74). English is the default every screen falls back
 * to. The screens' own texts are translated separately, language by language, in `i18n`.
 */
export const MENU_LANGUAGES = [
  'en',
  'kn',
  'hi',
  'ta',
  'te',
  'ml',
  'mr',
  'bn',
  'gu',
] as const;
export type TMenuLanguage = (typeof MENU_LANGUAGES)[number];
export const menuLanguageSchema = z.enum(MENU_LANGUAGES);

/** What can be translated on an item. A category has only a name. */
export const MENU_TRANSLATION_FIELDS = ['name', 'description'] as const;
export type TMenuTranslationField = (typeof MENU_TRANSLATION_FIELDS)[number];

/** How deep categories nest: a category, its sub-category, and one more level. */
export const MAX_CATEGORY_DEPTH = 3;
export const MAX_VARIANTS_PER_ITEM = 20;

/** Picture types the photo upload accepts, sent as the request's own Content-Type. */
export const MENU_PHOTO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
/** The biggest picture accepted, in bytes. A phone photo is usually 2 to 6 MB. */
export const MAX_MENU_PHOTO_BYTES = 8 * 1024 * 1024;
/** A saved photo is made to fit inside this many pixels on each side. */
export const MENU_PHOTO_MAX_SIDE = 800;

const nonEnglishLanguageSchema = menuLanguageSchema.exclude(['en']);

/** A name in another language. English is the item's own name, so it is not listed here. */
export const nameTranslationSchema = z.object({
  language: nonEnglishLanguageSchema,
  value: z.string().trim().min(1).max(80),
});

export const itemTranslationSchema = z.object({
  language: nonEnglishLanguageSchema,
  field: z.enum(MENU_TRANSLATION_FIELDS),
  value: z.string().trim().min(1).max(300),
});

function hasNoRepeats(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

const colourSchema = categorySchema.shape.colour;

export const saveCategoryBodySchema = z.object({
  /** Made on the device for a new category. */
  id: uuidSchema,
  parentId: uuidSchema.nullable(),
  name: z.string().trim().min(1).max(60),
  colour: colourSchema,
  translations: z
    .array(nameTranslationSchema)
    .max(MENU_LANGUAGES.length)
    .refine((rows) => hasNoRepeats(rows.map((row) => row.language)), {
      message: 'Each language can be listed once.',
    }),
});

export type TSaveCategoryBody = z.infer<typeof saveCategoryBodySchema>;

/** The new order of the categories under one parent (null: the top level). All of them, no others. */
export const reorderCategoriesBodySchema = z
  .object({
    parentId: uuidSchema.nullable(),
    ids: z.array(uuidSchema).min(1),
  })
  .refine((body) => hasNoRepeats(body.ids), {
    message: 'A category can be listed once.',
  });

export type TReorderCategoriesBody = z.infer<
  typeof reorderCategoriesBodySchema
>;

const variantBodySchema = z.object({
  id: uuidSchema,
  name: itemVariantSchema.shape.name,
  pricePaise: amountPaiseSchema,
  isDefault: z.boolean(),
});

/** The whole item, as the item editor sends it. A save replaces its variants and translations. */
export const saveMenuItemBodySchema = z
  .object({
    /** Made on the device for a new item. */
    id: uuidSchema,
    categoryId: uuidSchema,
    /** Capital letters and digits; lower case typed by a person is turned into capitals first. */
    code: z.string().trim().toUpperCase().pipe(shortCodeSchema),
    name: menuItemSchema.shape.name,
    description: z.string().trim().min(1).max(300).nullable(),
    foodType: foodTypeSchema,
    taxRateId: uuidSchema,
    stationId: uuidSchema,
    variants: z.array(variantBodySchema).min(1).max(MAX_VARIANTS_PER_ITEM),
    translations: z
      .array(itemTranslationSchema)
      .max(MENU_LANGUAGES.length * MENU_TRANSLATION_FIELDS.length),
  })
  .refine((body) => hasNoRepeats(body.variants.map((v) => v.id)), {
    message: 'A size can be listed once.',
    path: ['variants'],
  })
  .refine(
    (body) =>
      hasNoRepeats(body.variants.map((v) => v.name.trim().toLowerCase())),
    { message: 'Two sizes cannot have the same name.', path: ['variants'] },
  )
  .refine((body) => body.variants.filter((v) => v.isDefault).length === 1, {
    message: 'Exactly one size is shown first.',
    path: ['variants'],
  })
  .refine(
    (body) =>
      hasNoRepeats(body.translations.map((t) => `${t.language}:${t.field}`)),
    {
      message: 'Each language and field can be listed once.',
      path: ['translations'],
    },
  );

export type TSaveMenuItemBody = z.infer<typeof saveMenuItemBodySchema>;

/** The filters of the item list. A search matches the name or the short code. */
export const menuItemListQuerySchema = z.object({
  categoryId: uuidSchema.optional(),
  stationId: uuidSchema.optional(),
  q: z.string().trim().min(1).max(60).optional(),
});

export const catalogueQuerySchema = z.object({
  orderType: orderTypeSchema.default('table'),
  lang: menuLanguageSchema.default('en'),
});

export interface ICategory {
  id: string;
  parentId: string | null;
  name: string;
  sortOrder: number;
  colour: string | null;
  translations: { language: TMenuLanguage; value: string }[];
}

export interface IMenuItemRow {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  stationId: string;
  taxRateId: string;
  foodType: TFoodType;
  photoUrl: string | null;
  isCombo: boolean;
  /** The price of the size shown first. */
  pricePaise: number;
  variantCount: number;
}

export interface IMenuItemVariant {
  id: string;
  name: string;
  pricePaise: number;
  isDefault: boolean;
}

export interface IMenuItemDetail {
  id: string;
  categoryId: string;
  code: string;
  name: string;
  description: string | null;
  photoUrl: string | null;
  foodType: TFoodType;
  taxRateId: string;
  stationId: string;
  isCombo: boolean;
  variants: IMenuItemVariant[];
  translations: {
    language: TMenuLanguage;
    field: TMenuTranslationField;
    value: string;
  }[];
}

/**
 * The menu as billing and captain phones read it. Prices, sold-out marks, add-on groups and combos
 * are filled in as their features are built (docs/specs/menu-*.md): until then every item is
 * available, at its own price, with no add-ons.
 */
export interface IMenuCatalogue {
  orderType: TOrderType;
  language: TMenuLanguage;
  categories: {
    id: string;
    name: string;
    parentId: string | null;
    colour: string | null;
    sortOrder: number;
  }[];
  items: {
    id: string;
    code: string;
    /** In the asked language, English when that language is missing. */
    name: string;
    categoryId: string;
    foodType: TFoodType;
    photoUrl: string | null;
    isCombo: boolean;
    isAvailable: boolean;
    unavailableUntil: string | null;
    quickKey: number | null;
    variants: IMenuItemVariant[];
    addonGroupIds: string[];
  }[];
  addonGroups: never[];
  combos: never[];
  /** The number of the last menu event this catalogue includes (0 when there is none). */
  version: number;
}

/** What `menu.changed` carries: which categories or items changed, so a screen asks for them again. */
/** The answer to a photo upload. */
export interface IMenuPhotoResult {
  photoUrl: string;
}

export interface IMenuChangedPayload {
  kind: 'category' | 'item';
  ids: string[];
}
