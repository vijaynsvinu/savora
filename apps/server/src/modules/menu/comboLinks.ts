import type { TFoodType } from '@savora/shared';

import type { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../lib/AppError';
import type { TTx } from '../../lib/transaction';

// What ties a dish to the combos it is in. The dish service and the combo service both use it.

/** The live combos that have a matching size, as a fixed part or as an option. */
async function findCombosUsing(
  tx: TTx,
  variant: Prisma.ItemVariantWhereInput,
): Promise<{ id: string; name: string }[]> {
  return tx.menuItem.findMany({
    where: {
      isCombo: true,
      deletedAt: null,
      OR: [
        { comboParts: { some: { deletedAt: null, variant } } },
        {
          comboGroups: {
            some: {
              deletedAt: null,
              options: { some: { deletedAt: null, variant } },
            },
          },
        },
      ],
    },
    select: { id: true, name: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
}

/** A dish or size that is about to be removed must not be in a combo, or the combo would break. */
export async function assertNotInCombo(
  tx: TTx,
  variant: Prisma.ItemVariantWhereInput,
): Promise<void> {
  const combos = await findCombosUsing(tx, variant);

  if (combos.length > 0) {
    throw new AppError(
      409,
      'menu.used_in_combo',
      'A combo still uses this. Take it out of the combo first.',
      { combos: combos.map((combo) => combo.name).join(', ') },
    );
  }
}

interface IComboDishBasics {
  foodType: string;
  stationId: string;
}

/**
 * The two things a combo takes from its dishes, given in the combo's order. The food mark is the
 * strictest one, so a combo that can hold a non-veg dish is never shown as veg. The station is only a
 * stand-in (the first dish's), because each dish of a combo goes to its own station's ticket.
 */
export function deriveComboBasics(dishes: readonly IComboDishBasics[]): {
  foodType: TFoodType;
  stationId: string;
} {
  const has = (type: TFoodType) => dishes.some((d) => d.foodType === type);

  return {
    foodType: has('non_veg') ? 'non_veg' : has('egg') ? 'egg' : 'veg',
    stationId: dishes[0]!.stationId,
  };
}

/** Works the food mark and station out again for every combo with this dish. Returns their ids. */
export async function refreshCombosWith(
  tx: TTx,
  itemId: string,
): Promise<string[]> {
  const combos = await findCombosUsing(tx, { itemId });
  const dishSelect = {
    variant: {
      select: { item: { select: { foodType: true, stationId: true } } },
    },
  } as const;
  const order = [{ sortOrder: 'asc' as const }, { id: 'asc' as const }];

  for (const { id } of combos) {
    const parts = await tx.comboComponent.findMany({
      where: { comboItemId: id, deletedAt: null },
      select: dishSelect,
      orderBy: order,
    });
    const groups = await tx.comboChoiceGroup.findMany({
      where: { comboItemId: id, deletedAt: null },
      select: {
        options: {
          where: { deletedAt: null },
          select: dishSelect,
          orderBy: order,
        },
      },
      orderBy: order,
    });
    const dishes = [...parts, ...groups.flatMap((g) => g.options)];

    await tx.menuItem.update({
      where: { id },
      data: deriveComboBasics(dishes.map((d) => d.variant.item)),
    });
  }

  return combos.map((combo) => combo.id);
}
