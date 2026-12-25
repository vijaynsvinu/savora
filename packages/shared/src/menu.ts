import { z } from 'zod';

import type { ICatalogueCombo } from './combos';
import { uuidSchema } from './ids';
import { servingSchema, type TServing } from './servingTimes';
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
export const MAX_ADDONS_PER_GROUP = 40;
export const MAX_ADDON_GROUPS_PER_ITEM = 10;
/** Every size, in every branch and for every order type, still fits. */
export const MAX_PRICE_OVERRIDES_PER_ITEM = 200;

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
    serving: servingSchema,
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

const addonBodySchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1).max(60),
  pricePaise: amountPaiseSchema,
});

/** A group of add-ons and its rules, as the editor sends it. A save replaces the add-ons. */
export const saveAddonGroupBodySchema = z
  .object({
    /** Made on the device for a new group. */
    id: uuidSchema,
    name: z.string().trim().min(1).max(60),
    minPick: z.number().int().min(0).max(20),
    maxPick: z.number().int().min(1).max(20),
    addons: z.array(addonBodySchema).min(1).max(MAX_ADDONS_PER_GROUP),
  })
  .refine((body) => body.minPick <= body.maxPick, {
    message: 'The most picks cannot be below the fewest.',
    path: ['maxPick'],
  })
  .refine((body) => body.minPick <= body.addons.length, {
    message: 'The fewest picks cannot be more than the add-ons there are.',
    path: ['minPick'],
  })
  .refine((body) => hasNoRepeats(body.addons.map((a) => a.id)), {
    message: 'An add-on can be listed once.',
    path: ['addons'],
  })
  .refine(
    (body) => hasNoRepeats(body.addons.map((a) => a.name.trim().toLowerCase())),
    { message: 'Two add-ons cannot have the same name.', path: ['addons'] },
  );

export type TSaveAddonGroupBody = z.infer<typeof saveAddonGroupBodySchema>;

const priceOverrideBodySchema = z
  .object({
    variantId: uuidSchema,
    /** Null: every branch. */
    branchId: uuidSchema.nullable(),
    /** Null: every order type. */
    orderType: orderTypeSchema.nullable(),
    pricePaise: amountPaiseSchema,
  })
  // With neither it would be the size's own price, which is changed on the size
  .refine((o) => o.branchId !== null || o.orderType !== null, {
    message: 'A price needs a branch, an order type, or both.',
  });

/** What a dish offers and charges beyond its own sizes. A save replaces all three lists. */
export const saveItemPricingBodySchema = z
  .object({
    addonGroupIds: z.array(uuidSchema).max(MAX_ADDON_GROUPS_PER_ITEM),
    overrides: z
      .array(priceOverrideBodySchema)
      .max(MAX_PRICE_OVERRIDES_PER_ITEM),
    hiddenInBranchIds: z.array(uuidSchema),
  })
  .refine((body) => hasNoRepeats(body.addonGroupIds), {
    message: 'A group can be listed once.',
    path: ['addonGroupIds'],
  })
  .refine(
    (body) =>
      hasNoRepeats(
        body.overrides.map(
          (o) => `${o.variantId}|${o.branchId}|${o.orderType}`,
        ),
      ),
    {
      message: 'A size can have one price for each branch and order type.',
      path: ['overrides'],
    },
  )
  .refine((body) => hasNoRepeats(body.hiddenInBranchIds), {
    message: 'A branch can be listed once.',
    path: ['hiddenInBranchIds'],
  });

export type TSaveItemPricingBody = z.infer<typeof saveItemPricingBodySchema>;

export type TAddonPicksProblem = 'unknown_addon' | 'too_few' | 'too_many';

/**
 * Checks what a guest picked from one add-on group against its rules. Billing uses this when a line
 * is added, so a line with too few or too many picks is refused. An add-on picked twice counts twice
 * (two extra raitas). Returns null when the picks are fine.
 */
export function checkAddonPicks(
  group: Pick<IAddonGroup, 'minPick' | 'maxPick'> & {
    addons: readonly { id: string }[];
  },
  pickedAddonIds: readonly string[],
): TAddonPicksProblem | null {
  const known = new Set(group.addons.map((addon) => addon.id));

  if (pickedAddonIds.some((id) => !known.has(id))) return 'unknown_addon';
  if (pickedAddonIds.length < group.minPick) return 'too_few';
  if (pickedAddonIds.length > group.maxPick) return 'too_many';

  return null;
}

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
  serving: TServing;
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

export interface IAddonGroup {
  id: string;
  name: string;
  minPick: number;
  maxPick: number;
  addons: { id: string; name: string; pricePaise: number }[];
}

/** A price for one size at one branch or order type, as the editor shows and saves it. */
export interface IItemPriceOverride {
  variantId: string;
  branchId: string | null;
  orderType: TOrderType | null;
  pricePaise: number;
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
  serving: TServing;
  variants: IMenuItemVariant[];
  /** The add-on groups this dish offers, in order. */
  addonGroupIds: string[];
  overrides: IItemPriceOverride[];
  hiddenInBranchIds: string[];
  translations: {
    language: TMenuLanguage;
    field: TMenuTranslationField;
    value: string;
  }[];
}

/**
 * The menu as billing and captain phones read it, for one branch and one order type: prices follow
 * the price rules, a dish hidden in this branch is left out, and so is a combo that is not on sale. A
 * combo is in `items` like a dish; `combos` says what is in it.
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
    /** The item's own switch. For a combo, show the state in `combos`, which counts its dishes too. */
    isAvailable: boolean;
    unavailableUntil: string | null;
    /** When it can be ordered. Screens hide it outside these with `isServedAt`. */
    serving: TServing;
    quickKey: number | null;
    variants: IMenuItemVariant[];
    addonGroupIds: string[];
  }[];
  /** Only the groups that a listed dish offers. */
  addonGroups: IAddonGroup[];
  /** Only the combos in `items`, with what is in them and what the guest picks. */
  combos: ICatalogueCombo[];
  /** The number of the last menu event this catalogue includes (0 when there is none). */
  version: number;
}

/** How long a dish stays off: an hour, until the branch's day ends, or until someone turns it on. */
export const AVAILABILITY_UNTIL = [
  'one_hour',
  'end_of_day',
  'until_turned_on',
] as const;
export type TAvailabilityUntil = (typeof AVAILABILITY_UNTIL)[number];

/**
 * Turns a dish off or on for the signed-in person's branch. `until` says how long it stays off;
 * leaving it out means until someone turns it on. Turning a dish on takes no `until`.
 */
export const setAvailabilityBodySchema = z
  .object({
    isAvailable: z.boolean(),
    until: z.enum(AVAILABILITY_UNTIL).optional(),
  })
  .superRefine((body, ctx) => {
    if (body.isAvailable && body.until !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['until'],
        message: 'A dish that is turned on has no end time.',
      });
    }
  });
export type TSetAvailabilityBody = z.infer<typeof setAvailabilityBodySchema>;

/** One dish's switch in the signed-in person's branch. */
export interface IItemAvailability {
  itemId: string;
  isAvailable: boolean;
  /** UTC. Empty with isAvailable false means until someone turns it on. */
  unavailableUntil: string | null;
  /** The person who last flipped the switch; empty when the clock turned it back on. */
  changedBy: string | null;
  changedAt: string;
}

/** What `dish.availability` carries: the new state, so a tile changes without asking again. */
export interface IDishAvailabilityPayload {
  itemId: string;
  isAvailable: boolean;
  unavailableUntil: string | null;
}

/** The answer to a photo upload. */
export interface IMenuPhotoResult {
  photoUrl: string;
}

/** What `menu.changed` carries: which categories or items changed, so a screen asks for them again. */
export interface IMenuChangedPayload {
  /** `catalogue`: much changed at once (an import), so ask for all of it again. */
  kind: 'category' | 'item' | 'addon_group' | 'catalogue';
  ids: string[];
}
