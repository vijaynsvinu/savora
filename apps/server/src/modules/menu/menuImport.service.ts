import {
  CATEGORY_PATH_SEPARATOR,
  IMPORT_CHECK_MINUTES,
  MAX_IMPORT_ROWS,
  newId,
  type IImportCheck,
  type IImportResult,
  type IStaffContext,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { readWorkbook, type IReadSheet } from '../../lib/excel';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { announceMenuChanged } from './categories.service';
import { refreshCombosWith } from './comboLinks';
import {
  wantedSheet,
  planImport,
  type IImportPlan,
  type IPlannedDish,
} from './menuImport.plan';
import { TRANSLATION_ENTITY } from './translations';

// A sheet is first checked, which changes nothing, and then applied. The checked sheet waits in
// memory: a restart only means uploading it again.

/** A full sheet writes a few thousand rows. */
const APPLY_TIMEOUT_MS = 120_000;

interface ICheckedImport {
  staffId: string;
  branchId: string;
  sheets: IReadSheet[];
  /** The number of the last menu change when the sheet was checked. */
  version: number;
  /** What the check answered, to notice that the answer would be different now. */
  summary: string;
  expiresAt: number;
  /** The first apply's answer, so a lost response can be asked for again. */
  applying: Promise<IImportResult> | null;
}

export type TImportStore = Map<string, ICheckedImport>;

function expired(): AppError {
  return new AppError(
    404,
    'import.expired',
    'This check is too old or was replaced. Upload the sheet again.',
  );
}

function stale(): AppError {
  return new AppError(
    409,
    'import.stale',
    'The menu changed since the sheet was checked. Check it again.',
  );
}

async function readVersion(tx: TTx, branchId: string): Promise<number> {
  const last = await tx.event.findFirst({
    where: { branchId, type: 'menu.changed' },
    orderBy: { seq: 'desc' },
    select: { seq: true },
  });

  return last?.seq ?? 0;
}

function summarise(plan: IImportPlan): string {
  return JSON.stringify([
    plan.dishes.filter((d) => d.isNew).length,
    plan.dishes.filter((d) => !d.isNew).length,
    plan.unchanged,
    plan.skipped,
    plan.newCategories,
    plan.problems,
    plan.warnings,
  ]);
}

/** Says what a filled sheet would change. Nothing is saved. */
export async function checkImport(
  db: TDb,
  store: TImportStore,
  actor: IStaffContext,
  file: Buffer,
  now = Date.now(),
): Promise<IImportCheck> {
  const sheets = await readWorkbook(file, wantedSheet);

  // The limit is for the whole upload, whichever sheets the rows are on
  if (sheets.reduce((sum, s) => sum + s.rows.length, 0) > MAX_IMPORT_ROWS) {
    throw new AppError(
      400,
      'import.too_many_rows',
      `One upload takes at most ${MAX_IMPORT_ROWS} rows. Split the sheet.`,
      { max: MAX_IMPORT_ROWS },
    );
  }
  const { plan, version } = await runInTransaction(
    db,
    async (tx) => ({
      version: await readVersion(tx, actor.branchId),
      plan: await planImport(tx, actor, sheets),
    }),
    APPLY_TIMEOUT_MS,
  );
  const importId = newId();

  // One waiting sheet a person, so the memory they can hold stays small
  for (const [id, checked] of store) {
    if (checked.staffId === actor.staffId || checked.expiresAt <= now) {
      store.delete(id);
    }
  }

  store.set(importId, {
    staffId: actor.staffId,
    branchId: actor.branchId,
    sheets,
    version,
    summary: summarise(plan),
    expiresAt: now + IMPORT_CHECK_MINUTES * 60_000,
    applying: null,
  });

  return {
    importId,
    newCount: plan.dishes.filter((d) => d.isNew).length,
    updateCount: plan.dishes.filter((d) => !d.isNew).length,
    unchangedCount: plan.unchanged,
    errorCount: plan.skipped,
    newCategories: plan.newCategories.map((path) =>
      path.join(CATEGORY_PATH_SEPARATOR),
    ),
    ready: plan.ready,
    warnings: plan.warnings,
    errors: plan.problems,
  };
}

const pathKey = (path: string[]) => path.map((p) => p.toLowerCase()).join('>');

/** Makes the new categories, parents first, and gives the id of each path. */
async function createCategories(
  tx: TTx,
  paths: string[][],
): Promise<(path: string[]) => string> {
  const rows = await tx.category.findMany({
    where: { deletedAt: null },
    select: { id: true, parentId: true, name: true, sortOrder: true },
  });
  const find = (parentId: string | null, name: string) =>
    rows.find(
      (r) =>
        r.parentId === parentId && r.name.toLowerCase() === name.toLowerCase(),
    );
  const made = new Map<string, string>();
  const idOf = (path: string[]): string => {
    let parentId: string | null = null;

    for (const [index, name] of path.entries()) {
      parentId =
        made.get(pathKey(path.slice(0, index + 1))) ?? find(parentId, name)!.id;
    }

    return parentId!;
  };

  for (const path of paths) {
    const parentId = path.length > 1 ? idOf(path.slice(0, -1)) : null;
    const siblings = rows.filter((r) => r.parentId === parentId);
    const row = {
      id: newId(),
      parentId,
      name: path.at(-1)!,
      sortOrder: Math.max(-1, ...siblings.map((r) => r.sortOrder)) + 1,
    };

    await tx.category.create({ data: row });
    rows.push(row);
    made.set(pathKey(path), row.id);
  }

  return idOf;
}

/** New dishes go in together, which is much quicker than one at a time. */
async function createDishes(tx: TTx, dishes: IPlannedDish[]): Promise<void> {
  await tx.menuItem.createMany({
    data: dishes.map((dish) => ({ id: dish.id, ...dish.data })),
  });
  await tx.itemVariant.createMany({
    data: dishes.flatMap((dish) =>
      dish.newSizes.map((size) => ({ itemId: dish.id, ...size })),
    ),
  });
}

async function updateDish(tx: TTx, dish: IPlannedDish): Promise<void> {
  if (dish.dataChanged) {
    await tx.menuItem.update({ where: { id: dish.id }, data: dish.data });
  }

  for (const { id, ...size } of dish.changedSizes) {
    await tx.itemVariant.update({ where: { id }, data: size });
  }

  for (const size of dish.newSizes) {
    await tx.itemVariant.create({ data: { itemId: dish.id, ...size } });
  }
}

/** Prices and translations are added or changed. One that the sheet leaves out stays. */
async function writeExtras(tx: TTx, dish: IPlannedDish): Promise<void> {
  for (const price of dish.prices) {
    const { id, variantId, branchId, orderType, pricePaise } = price;

    if (id) {
      await tx.priceOverride.update({ where: { id }, data: { pricePaise } });
    } else {
      await tx.priceOverride.create({
        data: { variantId, branchId, orderType, pricePaise },
      });
    }
  }

  for (const row of dish.translations) {
    const key = {
      entity: TRANSLATION_ENTITY.item,
      entityId: dish.id,
      field: row.field,
      language: row.language,
    };

    await tx.translation.upsert({
      where: { entity_entityId_field_language: key },
      create: { ...key, value: row.value },
      update: { value: row.value, deletedAt: null },
    });
  }
}

async function writeImport(
  tx: TTx,
  actor: IStaffContext,
  importId: string,
  plan: IImportPlan,
): Promise<IImportResult> {
  const idOf = await createCategories(tx, plan.newCategories);

  for (const dish of plan.dishes) {
    if (dish.newCategory) dish.data.categoryId = idOf(dish.newCategory);
  }

  const added = plan.dishes.filter((d) => d.isNew);
  const changed = plan.dishes.filter((d) => !d.isNew);

  await createDishes(tx, added);

  for (const dish of changed) await updateDish(tx, dish);
  for (const dish of plan.dishes) await writeExtras(tx, dish);

  // A combo takes its food mark and station from its dishes
  for (const dish of changed.filter((d) => d.combosAffected)) {
    await refreshCombosWith(tx, dish.id);
  }

  const result = {
    created: added.length,
    updated: changed.length,
    skipped: plan.skipped,
  };

  if (plan.dishes.length === 0) return result;

  // One row and one event for the whole sheet
  await writeAuditLog(tx, {
    branchId: actor.branchId,
    entity: 'menu_import',
    entityId: importId,
    action: 'menu.import',
    userId: actor.staffId,
    before: changed.map((d) => ({
      ...d.before,
      prices: d.prices,
      translations: d.translations,
    })),
    after: {
      ...result,
      categories: plan.newCategories,
      dishes: plan.dishes.map((d) => ({
        id: d.id,
        ...d.data,
        sizes: [...d.changedSizes, ...d.newSizes],
        prices: d.prices,
        translations: d.translations,
      })),
    },
  });
  await announceMenuChanged(tx, actor, importId, {
    kind: 'catalogue',
    ids: [],
  });

  return result;
}

/** Imports the ready and warning rows of a checked sheet. Error rows are always left out. */
export async function applyImport(
  db: TDb,
  store: TImportStore,
  actor: IStaffContext,
  importId: string,
  now = Date.now(),
): Promise<IImportResult> {
  const checked = store.get(importId);

  if (
    !checked ||
    checked.staffId !== actor.staffId ||
    checked.branchId !== actor.branchId ||
    checked.expiresAt <= now
  ) {
    throw expired();
  }

  // Asked again, perhaps because the answer was lost: the same answer, nothing written twice
  if (checked.applying) return checked.applying;

  checked.applying = runInTransaction(
    db,
    async (tx) => {
      if ((await readVersion(tx, actor.branchId)) !== checked.version) {
        throw stale();
      }

      // Worked out again: a GST rate or station may have changed without a menu event
      const plan = await planImport(tx, actor, checked.sheets);

      if (summarise(plan) !== checked.summary) throw stale();

      return writeImport(tx, actor, importId, plan);
    },
    APPLY_TIMEOUT_MS,
  ).catch((error: unknown) => {
    // Nothing was saved, so it may be tried again
    checked.applying = null;
    throw error;
  });

  return checked.applying;
}
