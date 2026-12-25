import {
  calculateComboPrices,
  MAX_ITEM_NAME_LENGTH,
  MAX_SHORT_CODE_LENGTH,
  newId,
  type ICombo,
  type IComboDish,
  type IComboRow,
  type IStaffContext,
  type TFoodType,
  type TSaveComboBody,
} from '@savora/shared';

import type { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { announceMenuChanged } from './categories.service';
import { deriveComboBasics } from './comboLinks';
import { checkCodeFree, removeItem, toPhotoUrl } from './menuItems.service';
import {
  servingSelect,
  syncServingTimes,
  toServing,
  toServingDays,
} from './serving';
import {
  readTranslations,
  replaceTranslations,
  TRANSLATION_ENTITY,
} from './translations';

const inOrder = [
  { sortOrder: 'asc' },
  { id: 'asc' },
] satisfies Prisma.ComboComponentOrderByWithRelationInput[];

const dishSelect = {
  id: true,
  name: true,
  pricePaise: true,
  item: {
    select: {
      id: true,
      name: true,
      _count: { select: { variants: { where: { deletedAt: null } } } },
    },
  },
} satisfies Prisma.ItemVariantSelect;

const comboSelect = {
  id: true,
  code: true,
  name: true,
  categoryId: true,
  taxRateId: true,
  foodType: true,
  photoPath: true,
  isOnSale: true,
  ...servingSelect,
  variants: {
    where: { deletedAt: null },
    select: { id: true, pricePaise: true },
  },
  comboParts: {
    where: { deletedAt: null },
    select: { quantity: true, variant: { select: dishSelect } },
    orderBy: inOrder,
  },
  comboGroups: {
    where: { deletedAt: null },
    select: {
      id: true,
      name: true,
      minPick: true,
      maxPick: true,
      options: {
        where: { deletedAt: null },
        select: {
          id: true,
          extraPricePaise: true,
          variant: { select: dishSelect },
        },
        orderBy: inOrder,
      },
    },
    orderBy: inOrder,
  },
  branchItems: {
    where: { isHidden: true, deletedAt: null },
    select: { branchId: true },
    orderBy: { branchId: 'asc' },
  },
} satisfies Prisma.MenuItemSelect;

type TComboRow = Prisma.MenuItemGetPayload<{ select: typeof comboSelect }>;
type TDishRow = Prisma.ItemVariantGetPayload<{ select: typeof dishSelect }>;
type TComboContents = Omit<
  ICombo,
  'translations' | 'separatePricePaise' | 'savingPaise'
>;

function notFound(): AppError {
  return new AppError(404, 'request.not_found', 'We could not find that.');
}

function conflict(): AppError {
  return new AppError(
    409,
    'request.conflict',
    'Someone else changed this. Please check and try again.',
  );
}

function unknownReference(field: string): AppError {
  return new AppError(
    400,
    'menu.unknown_reference',
    'Something you picked does not exist any more.',
    { field },
  );
}

function toDish(row: TDishRow): IComboDish {
  return {
    itemId: row.item.id,
    variantId: row.id,
    itemName: row.item.name,
    variantName: row.item._count.variants > 1 ? row.name : null,
    pricePaise: row.pricePaise,
  };
}

function toContents(row: TComboRow): TComboContents {
  // The service keeps exactly one size on a combo
  const variant = row.variants[0]!;

  return {
    id: row.id,
    variantId: variant.id,
    code: row.code,
    name: row.name,
    categoryId: row.categoryId,
    taxRateId: row.taxRateId,
    pricePaise: variant.pricePaise,
    isOnSale: row.isOnSale,
    serving: toServing(row),
    foodType: row.foodType as TFoodType,
    photoUrl: toPhotoUrl(row.photoPath),
    fixedParts: row.comboParts.map((part) => ({
      ...toDish(part.variant),
      quantity: part.quantity,
    })),
    choiceGroups: row.comboGroups.map((group) => ({
      ...group,
      options: group.options.map((option) => ({
        ...toDish(option.variant),
        id: option.id,
        extraPricePaise: option.extraPricePaise,
      })),
    })),
    hiddenInBranchIds: row.branchItems.map((b) => b.branchId),
  };
}

/** The live combos with what is in them, by name. Billing asks for the ones on sale only. */
export async function readCombos(
  db: TDb | TTx,
  onlyOnSale = false,
): Promise<TComboContents[]> {
  const rows = await db.menuItem.findMany({
    where: {
      isCombo: true,
      deletedAt: null,
      ...(onlyOnSale ? { isOnSale: true } : undefined),
    },
    select: comboSelect,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });

  // A combo removed while it was being read has no size left: leave it out
  return rows.filter((row) => row.variants.length > 0).map(toContents);
}

async function readCombo(db: TDb | TTx, id: string): Promise<ICombo> {
  const row = await db.menuItem.findFirst({
    where: { id, isCombo: true, deletedAt: null },
    select: comboSelect,
  });

  // No size left means it was removed while it was being read
  if (!row || row.variants.length === 0) throw notFound();

  const contents = toContents(row);
  const translations = await readTranslations(db, TRANSLATION_ENTITY.item, [
    id,
  ]);

  return {
    ...contents,
    ...calculateComboPrices(contents),
    translations: (translations.get(id) ?? []).map(({ language, value }) => ({
      language,
      value,
    })),
  };
}

export async function listCombos(db: TDb): Promise<IComboRow[]> {
  const combos = await readCombos(db);

  return combos.map((combo) => ({
    id: combo.id,
    code: combo.code,
    name: combo.name,
    categoryId: combo.categoryId,
    pricePaise: combo.pricePaise,
    isOnSale: combo.isOnSale,
    serving: combo.serving,
    foodType: combo.foodType,
    photoUrl: combo.photoUrl,
    fixedPartCount: combo.fixedParts.length,
    choiceGroupCount: combo.choiceGroups.length,
    hiddenInBranchIds: combo.hiddenInBranchIds,
    ...calculateComboPrices(combo),
  }));
}

export async function getCombo(db: TDb, id: string): Promise<ICombo> {
  return readCombo(db, id);
}

/** Checks the category, the GST rate and every dish, and gives the dishes in the combo's order. */
async function checkReferences(tx: TTx, body: TSaveComboBody) {
  const [category, taxRate] = await Promise.all([
    tx.category.findFirst({
      where: { id: body.categoryId, deletedAt: null },
      select: { id: true },
    }),
    tx.taxRate.findFirst({
      where: { id: body.taxRateId, deletedAt: null },
      select: { id: true },
    }),
  ]);

  if (!category) throw unknownReference('categoryId');
  if (!taxRate) throw unknownReference('taxRateId');

  const variantIds = [
    ...body.fixedParts.map((part) => part.variantId),
    ...body.choiceGroups.flatMap((g) => g.options.map((o) => o.variantId)),
  ];
  const variants = await tx.itemVariant.findMany({
    where: {
      id: { in: variantIds },
      deletedAt: null,
      item: { deletedAt: null },
    },
    select: {
      id: true,
      item: { select: { isCombo: true, foodType: true, stationId: true } },
    },
  });
  const itemByVariant = new Map(variants.map((v) => [v.id, v.item]));

  return variantIds.map((variantId) => {
    const item = itemByVariant.get(variantId);

    if (!item) throw unknownReference('variantId');

    if (item.isCombo) {
      throw new AppError(
        400,
        'menu.combo_in_combo',
        'A combo cannot be put inside a combo.',
      );
    }

    return item;
  });
}

/** Makes the fixed parts exactly the ones in the body, in its order. */
async function syncParts(
  tx: TTx,
  comboItemId: string,
  parts: TSaveComboBody['fixedParts'],
): Promise<void> {
  await tx.comboComponent.updateMany({
    where: {
      comboItemId,
      deletedAt: null,
      variantId: { notIn: parts.map((part) => part.variantId) },
    },
    data: { deletedAt: new Date() },
  });

  for (const [index, { variantId, quantity }] of parts.entries()) {
    const data = { quantity, sortOrder: index, deletedAt: null };

    await tx.comboComponent.upsert({
      where: { comboItemId_variantId: { comboItemId, variantId } },
      create: { comboItemId, variantId, ...data },
      update: data,
    });
  }
}

/** Makes the choice groups and their options exactly the ones in the body, in its order. */
async function syncGroups(
  tx: TTx,
  comboItemId: string,
  groups: TSaveComboBody['choiceGroups'],
): Promise<void> {
  const options = groups.flatMap((group) =>
    group.options.map((option, sortOrder) => ({
      ...option,
      groupId: group.id,
      sortOrder,
    })),
  );
  const groupIds = groups.map((group) => group.id);
  const optionIds = options.map((option) => option.id);
  const [knownGroups, knownOptions] = await Promise.all([
    tx.comboChoiceGroup.findMany({
      where: { id: { in: groupIds } },
      select: { comboItemId: true },
    }),
    tx.comboChoiceOption.findMany({
      where: { id: { in: optionIds } },
      select: { group: { select: { comboItemId: true } } },
    }),
  ]);
  const owners = [
    ...knownGroups.map((group) => group.comboItemId),
    ...knownOptions.map((option) => option.group.comboItemId),
  ];

  // A group or option id that belongs to another combo must never be taken over
  if (owners.some((owner) => owner !== comboItemId)) throw conflict();

  const now = new Date();

  await tx.comboChoiceOption.updateMany({
    where: {
      group: { comboItemId },
      deletedAt: null,
      id: { notIn: optionIds },
    },
    data: { deletedAt: now },
  });
  await tx.comboChoiceGroup.updateMany({
    where: { comboItemId, deletedAt: null, id: { notIn: groupIds } },
    data: { deletedAt: now },
  });

  for (const [index, { id, name, minPick, maxPick }] of groups.entries()) {
    const data = { name, minPick, maxPick, sortOrder: index, deletedAt: null };

    await tx.comboChoiceGroup.upsert({
      where: { id },
      create: { id, comboItemId, ...data },
      update: data,
    });
  }

  for (const { id, ...option } of options) {
    const data = { ...option, deletedAt: null };

    await tx.comboChoiceOption.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
    });
  }
}

async function saveCombo(
  tx: TTx,
  actor: IStaffContext,
  body: TSaveComboBody,
  mode: 'create' | 'update',
): Promise<ICombo> {
  const before = mode === 'update' ? await readCombo(tx, body.id) : null;

  if (!before) {
    const taken = await tx.menuItem.findUnique({
      where: { id: body.id },
      select: { id: true },
    });

    if (taken) throw conflict();
  }

  const dishes = await checkReferences(tx, body);

  await checkCodeFree(tx, body);

  const data = {
    categoryId: body.categoryId,
    taxRateId: body.taxRateId,
    code: body.code,
    name: body.name,
    isOnSale: body.isOnSale,
    servingDays: toServingDays(body.serving.days),
    ...deriveComboBasics(dishes),
  };

  if (before) {
    await tx.menuItem.update({ where: { id: body.id }, data });
    // The same size row is kept: branch prices and bill lines point to it
    await tx.itemVariant.update({
      where: { id: before.variantId },
      data: { pricePaise: body.pricePaise },
    });
  } else {
    await tx.menuItem.create({
      data: { id: body.id, isCombo: true, ...data },
    });
    await tx.itemVariant.create({
      data: {
        id: newId(),
        itemId: body.id,
        name: 'Regular',
        pricePaise: body.pricePaise,
        isDefault: true,
      },
    });
  }

  await syncServingTimes(tx, body.id, body.serving.times);
  await syncParts(tx, body.id, body.fixedParts);
  await syncGroups(tx, body.id, body.choiceGroups);
  await replaceTranslations(
    tx,
    TRANSLATION_ENTITY.item,
    body.id,
    body.translations.map((row) => ({ ...row, field: 'name' })),
  );

  const after = await readCombo(tx, body.id);

  await writeAuditLog(tx, {
    branchId: actor.branchId,
    entity: 'menu_item',
    entityId: body.id,
    action: 'combo.save',
    userId: actor.staffId,
    before,
    after,
  });
  await announceMenuChanged(tx, actor, body.id, {
    kind: 'item',
    ids: [body.id],
  });

  return after;
}

export async function createCombo(
  db: TDb,
  actor: IStaffContext,
  body: TSaveComboBody,
): Promise<ICombo> {
  return runInTransaction(db, (tx) => saveCombo(tx, actor, body, 'create'));
}

/** The body's id is the combo to change: the route puts the id from the path there. */
export async function updateCombo(
  db: TDb,
  actor: IStaffContext,
  body: TSaveComboBody,
): Promise<ICombo> {
  return runInTransaction(db, (tx) => saveCombo(tx, actor, body, 'update'));
}

/** A free short code made from another one: THL gives THL2, then THL3. */
async function findFreeCode(tx: TTx, code: string): Promise<string> {
  const rows = await tx.menuItem.findMany({
    where: { deletedAt: null },
    select: { code: true },
  });
  const taken = new Set(rows.map((row) => row.code));

  for (let number = 2; ; number += 1) {
    const suffix = String(number);
    const free = code.slice(0, MAX_SHORT_CODE_LENGTH - suffix.length) + suffix;

    if (!taken.has(free)) return free;
  }
}

/**
 * Makes a new combo with the same dishes and rules, all with new ids. It starts off sale, so a
 * half-changed copy is never on the billing screen. The photo, the names in other languages, branch
 * prices and hiding are not copied: they belong to the first combo.
 */
export async function copyCombo(
  db: TDb,
  actor: IStaffContext,
  id: string,
  copyId: string,
): Promise<ICombo> {
  return runInTransaction(db, async (tx) => {
    const source = await readCombo(tx, id);
    const suffix = ' copy';

    return saveCombo(
      tx,
      actor,
      {
        id: copyId,
        name: `${source.name.slice(0, MAX_ITEM_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`,
        code: await findFreeCode(tx, source.code),
        categoryId: source.categoryId,
        pricePaise: source.pricePaise,
        taxRateId: source.taxRateId,
        isOnSale: false,
        serving: source.serving,
        fixedParts: source.fixedParts.map(({ variantId, quantity }) => ({
          variantId,
          quantity,
        })),
        choiceGroups: source.choiceGroups.map((group) => ({
          ...group,
          id: newId(),
          options: group.options.map(({ variantId, extraPricePaise }) => ({
            id: newId(),
            variantId,
            extraPricePaise,
          })),
        })),
        translations: [],
      },
      'create',
    );
  });
}

/** Removes a combo (kept in the database as deleted). A bill that has it keeps its own line. */
export async function deleteCombo(
  db: TDb,
  actor: IStaffContext,
  id: string,
): Promise<void> {
  await runInTransaction(db, async (tx) => {
    const before = await readCombo(tx, id);

    // Its dishes can be removed from now on
    await syncParts(tx, id, []);
    await syncGroups(tx, id, []);
    await removeItem(tx, actor, id, 'combo.delete', before);
  });
}
