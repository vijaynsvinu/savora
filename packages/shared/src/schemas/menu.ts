import { z } from 'zod';

import { uuidSchema } from '../ids';
import { orderTypeSchema } from '../status';
import {
  amountPaiseSchema,
  dishQuantitySchema,
  MAX_ITEM_NAME_LENGTH,
  percentBpSchema,
  shortCodeSchema,
} from './limits';

// Menu records as stored, with the field names of the feature plan's data
// model. API bodies for creating and changing them are added by the menu
// features (docs/specs/menu-*.md).

export const FOOD_TYPES = ['veg', 'non_veg', 'egg'] as const;
export type TFoodType = (typeof FOOD_TYPES)[number];
export const foodTypeSchema = z.enum(FOOD_TYPES);

export const taxRateSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1).max(40),
  rateBp: percentBpSchema,
});

export const stationSchema = z.object({
  id: uuidSchema,
  branchId: uuidSchema,
  name: z.string().trim().min(1).max(40),
  printerId: uuidSchema.nullable(),
  backupPrinterId: uuidSchema.nullable(),
});

export const categorySchema = z.object({
  id: uuidSchema,
  parentId: uuidSchema.nullable(),
  name: z.string().trim().min(1).max(60),
  sortOrder: z.number().int().min(0),
  colour: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable(),
});

export const menuItemSchema = z.object({
  id: uuidSchema,
  categoryId: uuidSchema,
  code: shortCodeSchema,
  name: z.string().trim().min(1).max(MAX_ITEM_NAME_LENGTH),
  foodType: foodTypeSchema,
  taxRateId: uuidSchema,
  stationId: uuidSchema,
  isCombo: z.boolean(),
});

/** Every item has at least one variant ("Regular" when it has no sizes). */
export const itemVariantSchema = z.object({
  id: uuidSchema,
  itemId: uuidSchema,
  name: z.string().trim().min(1).max(40),
  pricePaise: amountPaiseSchema,
});

export const addonGroupSchema = z
  .object({
    id: uuidSchema,
    name: z.string().trim().min(1).max(60),
    minPick: z.number().int().min(0).max(20),
    maxPick: z.number().int().min(1).max(20),
  })
  .refine((group) => group.minPick <= group.maxPick, {
    message: 'minPick must not be more than maxPick.',
  });

export const addonSchema = z.object({
  id: uuidSchema,
  groupId: uuidSchema,
  name: z.string().trim().min(1).max(60),
  pricePaise: amountPaiseSchema,
});

export const itemAddonGroupSchema = z.object({
  itemId: uuidSchema,
  groupId: uuidSchema,
});

/** A price for one variant at one branch or for one order type. The most specific match wins. */
export const priceOverrideSchema = z
  .object({
    id: uuidSchema,
    variantId: uuidSchema,
    branchId: uuidSchema.nullable(),
    orderType: orderTypeSchema.nullable(),
    pricePaise: amountPaiseSchema,
  })
  // With no branch and no order type it would be the variant's own price, which is changed on the variant
  .refine((o) => o.branchId !== null || o.orderType !== null, {
    message: 'An override needs a branch, an order type, or both',
  });

export const comboComponentSchema = z.object({
  id: uuidSchema,
  comboItemId: uuidSchema,
  variantId: uuidSchema,
  quantity: dishQuantitySchema,
});

export const comboChoiceGroupSchema = z
  .object({
    id: uuidSchema,
    comboItemId: uuidSchema,
    name: z.string().trim().min(1).max(60),
    minPick: z.number().int().min(0).max(20),
    maxPick: z.number().int().min(1).max(20),
    sortOrder: z.number().int().min(0),
  })
  .refine((group) => group.minPick <= group.maxPick, {
    message: 'minPick must not be more than maxPick.',
  });

export const comboChoiceOptionSchema = z.object({
  id: uuidSchema,
  groupId: uuidSchema,
  variantId: uuidSchema,
  extraPricePaise: amountPaiseSchema,
});

export type TTaxRate = z.infer<typeof taxRateSchema>;
export type TStation = z.infer<typeof stationSchema>;
export type TCategory = z.infer<typeof categorySchema>;
export type TMenuItem = z.infer<typeof menuItemSchema>;
export type TItemVariant = z.infer<typeof itemVariantSchema>;
export type TAddonGroup = z.infer<typeof addonGroupSchema>;
export type TAddon = z.infer<typeof addonSchema>;
export type TItemAddonGroup = z.infer<typeof itemAddonGroupSchema>;
export type TPriceOverride = z.infer<typeof priceOverrideSchema>;
export type TComboComponent = z.infer<typeof comboComponentSchema>;
export type TComboChoiceGroup = z.infer<typeof comboChoiceGroupSchema>;
export type TComboChoiceOption = z.infer<typeof comboChoiceOptionSchema>;

/**
 * The unit price for a variant, in the order the spec gives
 * (docs/specs/menu-addons-and-prices.md): the override for this branch and
 * this order type, then this branch and any type, then any branch and this
 * order type, then the variant's own price.
 */
export const resolveVariantPricePaise = (
  variant: Pick<TItemVariant, 'id' | 'pricePaise'>,
  overrides: readonly TPriceOverride[],
  context: { branchId: string; orderType: z.infer<typeof orderTypeSchema> },
): number => {
  const forVariant = overrides.filter((o) => o.variantId === variant.id);

  const match =
    forVariant.find(
      (o) =>
        o.branchId === context.branchId && o.orderType === context.orderType,
    ) ??
    forVariant.find(
      (o) => o.branchId === context.branchId && o.orderType === null,
    ) ??
    forVariant.find(
      (o) => o.branchId === null && o.orderType === context.orderType,
    );

  return match ? match.pricePaise : variant.pricePaise;
};
