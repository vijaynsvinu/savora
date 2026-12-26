import {
  calculateComboUnitPrice,
  checkAddonPicks,
  checkComboPicks,
  type TAddOrderLineBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TTx } from '../../lib/transaction';

// Checks what the guest picked against the dish's own add-on groups and combo groups, and copies
// the names and prices for the line.

function wrongPicks(problem: string): AppError {
  return new AppError(
    400,
    'validation.failed',
    'The choices for this dish are not right.',
    { problem },
  );
}

/**
 * Every group offered on the dish is checked, so a group that must be picked from cannot be left
 * out. An add-on taken twice counts twice.
 */
export async function readAddonPicks(
  tx: TTx,
  itemId: string,
  picks: TAddOrderLineBody['addons'],
) {
  const links = await tx.itemAddonGroup.findMany({
    where: { itemId, deletedAt: null, group: { deletedAt: null } },
    select: {
      group: {
        select: {
          minPick: true,
          maxPick: true,
          addons: {
            where: { deletedAt: null },
            select: { id: true, name: true, pricePaise: true },
          },
        },
      },
    },
  });
  const offered = new Map(
    links.flatMap(({ group }) => group.addons).map((one) => [one.id, one]),
  );
  const rows = picks.map(({ addonId, quantity }) => {
    const addon = offered.get(addonId);

    if (!addon) throw wrongPicks('unknown_addon');

    return {
      addonId,
      quantity,
      name: addon.name,
      pricePaise: addon.pricePaise,
    };
  });

  for (const { group } of links) {
    const inGroup = new Set(group.addons.map((addon) => addon.id));
    const problem = checkAddonPicks(
      group,
      rows
        .filter((row) => inGroup.has(row.addonId))
        .flatMap((row) => Array<string>(row.quantity).fill(row.addonId)),
    );

    if (problem) throw wrongPicks(problem);
  }

  return {
    rows,
    extraPaise: rows.reduce(
      (sum, row) => sum + row.pricePaise * row.quantity,
      0,
    ),
  };
}

/** The picks of a combo. Anything picked on a dish that is not a combo is refused. */
export async function readComboPicks(
  tx: TTx,
  item: { id: string; isCombo: boolean },
  optionIds: readonly string[],
) {
  if (!item.isCombo) {
    if (optionIds.length > 0) throw wrongPicks('not_a_combo');

    return { rows: [], extraPaise: 0 };
  }

  const groups = await tx.comboChoiceGroup.findMany({
    where: { comboItemId: item.id, deletedAt: null },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      minPick: true,
      maxPick: true,
      options: {
        where: { deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          variantId: true,
          extraPricePaise: true,
          variant: {
            select: {
              name: true,
              item: {
                select: {
                  name: true,
                  variants: {
                    where: { deletedAt: null },
                    select: { id: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  const problem = checkComboPicks(groups, optionIds);

  if (problem) throw wrongPicks(problem);

  const picked = new Set(optionIds);
  // In the combo's own order, however the screen sent them
  const rows = groups
    .flatMap((group) => group.options)
    .filter((option) => picked.has(option.id))
    .map((option) => ({
      comboChoiceOptionId: option.id,
      variantId: option.variantId,
      name: toLineName(option.variant.item, option.variant.name),
      extraPricePaise: option.extraPricePaise,
    }));

  return { rows, extraPaise: calculateComboUnitPrice(0, groups, optionIds) };
}

/** A dish with one size is named alone; with more, "Filter Coffee, Small". */
export function toLineName(
  item: { name: string; variants: readonly unknown[] },
  variantName: string,
): string {
  return item.variants.length > 1 ? `${item.name}, ${variantName}` : item.name;
}
