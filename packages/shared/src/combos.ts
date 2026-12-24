import { z } from 'zod';

import { uuidSchema } from './ids';
import {
  MENU_LANGUAGES,
  nameTranslationSchema,
  type TMenuLanguage,
} from './menu';
import { servingSchema, type TServing } from './servingTimes';
import { amountPaiseSchema, shortCodeSchema } from './schemas/limits';
import {
  comboChoiceGroupSchema,
  menuItemSchema,
  type TFoodType,
} from './schemas/menu';

// Combos: what the combo editor sends, the answers, and the rules billing and the combo dialog share
// (docs/specs/menu-combos.md).

export const MAX_COMBO_PARTS = 30;
export const MAX_COMBO_GROUPS = 10;
export const MAX_COMBO_OPTIONS_PER_GROUP = 40;

function hasNoRepeats(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

const comboOptionBodySchema = z.object({
  id: uuidSchema,
  variantId: uuidSchema,
  extraPricePaise: amountPaiseSchema,
});

const comboGroupBodySchema = z
  .object({
    id: uuidSchema,
    name: comboChoiceGroupSchema.shape.name,
    minPick: comboChoiceGroupSchema.shape.minPick,
    maxPick: comboChoiceGroupSchema.shape.maxPick,
    options: z
      .array(comboOptionBodySchema)
      .min(1)
      .max(MAX_COMBO_OPTIONS_PER_GROUP),
  })
  .refine((group) => group.minPick <= group.maxPick, {
    message: 'The most picks cannot be below the fewest.',
    path: ['maxPick'],
  })
  // An option can be picked once, so a guest could never finish this combo
  .refine((group) => group.minPick <= group.options.length, {
    message: 'The fewest picks cannot be more than the options there are.',
    path: ['minPick'],
  })
  .refine((group) => hasNoRepeats(group.options.map((o) => o.variantId)), {
    message: 'A dish and size can be offered once in a group.',
    path: ['options'],
  });

/** The whole combo, as the combo editor sends it. Parts, groups and options keep the order given. */
export const saveComboBodySchema = z
  .object({
    /** Made on the device for a new combo. */
    id: uuidSchema,
    name: menuItemSchema.shape.name,
    /** Capital letters and digits; lower case typed by a person is turned into capitals first. */
    code: z.string().trim().toUpperCase().pipe(shortCodeSchema),
    categoryId: uuidSchema,
    pricePaise: amountPaiseSchema,
    taxRateId: uuidSchema,
    /** Off keeps the combo and leaves it out of billing. */
    isOnSale: z.boolean(),
    serving: servingSchema,
    fixedParts: z
      .array(
        z.object({
          variantId: uuidSchema,
          quantity: z.number().int().min(1).max(99),
        }),
      )
      .max(MAX_COMBO_PARTS),
    choiceGroups: z.array(comboGroupBodySchema).max(MAX_COMBO_GROUPS),
    translations: z.array(nameTranslationSchema).max(MENU_LANGUAGES.length),
  })
  // With only optional groups a guest could pay the price and get nothing
  .refine(
    (body) =>
      body.fixedParts.length > 0 ||
      body.choiceGroups.some((group) => group.minPick > 0),
    {
      message:
        'A combo needs an item that is always in it, or a group the guest must pick from.',
      path: ['fixedParts'],
    },
  )
  .refine((body) => hasNoRepeats(body.fixedParts.map((p) => p.variantId)), {
    message: 'A dish and size can be listed once. Raise its quantity instead.',
    path: ['fixedParts'],
  })
  .refine((body) => hasNoRepeats(body.choiceGroups.map((g) => g.id)), {
    message: 'A group can be listed once.',
    path: ['choiceGroups'],
  })
  .refine(
    (body) =>
      hasNoRepeats(
        body.choiceGroups.flatMap((g) => g.options.map((o) => o.id)),
      ),
    { message: 'An option can be listed once.', path: ['choiceGroups'] },
  )
  .refine((body) => hasNoRepeats(body.translations.map((t) => t.language)), {
    message: 'Each language can be listed once.',
    path: ['translations'],
  });

export type TSaveComboBody = z.infer<typeof saveComboBodySchema>;

/** The id of the new combo, made on the device. */
export const copyComboBodySchema = z.object({ newId: uuidSchema });

/** A dish and size inside a combo, with its own price outside the combo. */
export interface IComboDish {
  itemId: string;
  variantId: string;
  itemName: string;
  /** Empty when the dish has one size only. */
  variantName: string | null;
  pricePaise: number;
}

export interface IComboPart extends IComboDish {
  quantity: number;
}

export interface IComboOption extends IComboDish {
  id: string;
  extraPricePaise: number;
}

export interface IComboPrices {
  /** What the same food costs bought one by one: the parts, plus the first option of each group. */
  separatePricePaise: number;
  /** Below zero when the combo costs more than its parts. */
  savingPaise: number;
}

export interface ICombo extends IComboPrices {
  id: string;
  /** The combo's one size, which a bill line and a branch price point to. It never changes. */
  variantId: string;
  code: string;
  name: string;
  categoryId: string;
  taxRateId: string;
  pricePaise: number;
  isOnSale: boolean;
  serving: TServing;
  /** Worked out from the dishes in it: non-veg if any is, else egg if any is, else veg. */
  foodType: TFoodType;
  photoUrl: string | null;
  fixedParts: IComboPart[];
  choiceGroups: {
    id: string;
    name: string;
    minPick: number;
    maxPick: number;
    options: IComboOption[];
  }[];
  /** Branches that hide it. Changed with the pricing of the combo, like any dish. */
  hiddenInBranchIds: string[];
  translations: { language: TMenuLanguage; value: string }[];
}

/** One line of the combos list. */
export interface IComboRow extends IComboPrices {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  pricePaise: number;
  isOnSale: boolean;
  serving: TServing;
  foodType: TFoodType;
  photoUrl: string | null;
  fixedPartCount: number;
  choiceGroupCount: number;
  hiddenInBranchIds: string[];
}

export interface IAvailabilityState {
  isAvailable: boolean;
  /** UTC. Empty with isAvailable false means until someone turns it on. */
  unavailableUntil: string | null;
}

/**
 * A combo as billing reads it. `isAvailable` is what the tile shows: the combo's own switch together
 * with its dishes. Each dish carries its own switch, because a dish hidden in the branch is not in the
 * catalogue's `items` and can still be sold inside a combo.
 */
export interface ICatalogueCombo extends IAvailabilityState {
  itemId: string;
  fixedParts: (IAvailabilityState & {
    itemId: string;
    variantId: string;
    itemName: string;
    variantName: string | null;
    quantity: number;
  })[];
  choiceGroups: {
    id: string;
    name: string;
    minPick: number;
    maxPick: number;
    options: (IAvailabilityState & {
      id: string;
      itemId: string;
      variantId: string;
      itemName: string;
      variantName: string | null;
      extraPricePaise: number;
    })[];
  }[];
}

/**
 * The price of the same food bought one by one, with the first option of each group, and what the
 * guest saves. The extra charge of those options is part of what the combo costs, so it lowers the
 * saving. The editor uses this while the person types, before anything is saved.
 */
export function calculateComboPrices(combo: {
  pricePaise: number;
  fixedParts: readonly { pricePaise: number; quantity: number }[];
  choiceGroups: readonly {
    options: readonly { pricePaise: number; extraPricePaise: number }[];
  }[];
}): IComboPrices {
  const firstOptions = combo.choiceGroups.flatMap((g) => g.options.slice(0, 1));
  const parts = combo.fixedParts.reduce(
    (sum, part) => sum + part.pricePaise * part.quantity,
    0,
  );
  const options = firstOptions.reduce((sum, o) => sum + o.pricePaise, 0);
  const extras = firstOptions.reduce((sum, o) => sum + o.extraPricePaise, 0);
  const separatePricePaise = parts + options;

  return {
    separatePricePaise,
    savingPaise: separatePricePaise - (combo.pricePaise + extras),
  };
}

export type TComboPicksProblem =
  'unknown_option' | 'repeated_option' | 'too_few' | 'too_many';

type TGroupRules = {
  minPick: number;
  maxPick: number;
  options: readonly { id: string }[];
};

/**
 * Checks the options a guest picked in a combo against every group's rules. Billing refuses the line
 * when there is a problem, and the dialog keeps Add off. Unlike add-ons, an option can be picked once.
 * Returns null when the picks are fine.
 */
export function checkComboPicks(
  groups: readonly TGroupRules[],
  pickedOptionIds: readonly string[],
): TComboPicksProblem | null {
  const known = new Set(groups.flatMap((g) => g.options.map((o) => o.id)));

  if (pickedOptionIds.some((id) => !known.has(id))) return 'unknown_option';
  if (!hasNoRepeats(pickedOptionIds)) return 'repeated_option';

  const picked = new Set(pickedOptionIds);

  for (const group of groups) {
    const count = group.options.filter((o) => picked.has(o.id)).length;

    if (count < group.minPick) return 'too_few';
    if (count > group.maxPick) return 'too_many';
  }

  return null;
}

/** The unit price of a combo line: the combo price plus the extra charge of each picked option. */
export function calculateComboUnitPrice(
  comboPricePaise: number,
  groups: readonly {
    options: readonly { id: string; extraPricePaise: number }[];
  }[],
  pickedOptionIds: readonly string[],
): number {
  const picked = new Set(pickedOptionIds);

  return groups
    .flatMap((group) => group.options)
    .filter((option) => picked.has(option.id))
    .reduce((sum, option) => sum + option.extraPricePaise, comboPricePaise);
}

/** When it is back, as a number that can be compared: 0 is on now, Infinity is until turned on. */
function toOffUntil(state: IAvailabilityState): number {
  if (state.isAvailable) return 0;

  return state.unavailableUntil ? Date.parse(state.unavailableUntil) : Infinity;
}

/**
 * Whether a combo can be sold: its own switch is on, every dish that is always in it is on, and each
 * group still has enough options to pick from. When it cannot, `unavailableUntil` is when the last of
 * those comes back. A screen that hears `dish.availability` for a dish changes that dish's state inside
 * the combo and calls this again.
 */
export function resolveComboAvailability(
  ownSwitch: IAvailabilityState,
  combo: {
    fixedParts: readonly IAvailabilityState[];
    choiceGroups: readonly {
      minPick: number;
      options: readonly IAvailabilityState[];
    }[];
  },
): IAvailabilityState {
  // A group that needs 2 picks is ready when its second option is back
  const groupsReady = combo.choiceGroups
    .filter((group) => group.minPick > 0)
    .map((group) => {
      const times = group.options.map(toOffUntil).sort((a, b) => a - b);

      return times[group.minPick - 1] ?? Infinity;
    });
  const until = Math.max(
    toOffUntil(ownSwitch),
    ...combo.fixedParts.map(toOffUntil),
    ...groupsReady,
  );

  return {
    isAvailable: until === 0,
    unavailableUntil:
      until === 0 || until === Infinity ? null : new Date(until).toISOString(),
  };
}
