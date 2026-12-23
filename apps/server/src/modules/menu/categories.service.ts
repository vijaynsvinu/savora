import {
  MAX_CATEGORY_DEPTH,
  type ICategory,
  type IMenuChangedPayload,
  type IStaffContext,
  type TReorderCategoriesBody,
  type TSaveCategoryBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { runInTransaction, type TTx } from '../../lib/transaction';
import {
  readTranslations,
  removeTranslations,
  replaceTranslations,
  TRANSLATION_ENTITY,
} from './translations';

const categorySelect = {
  id: true,
  parentId: true,
  name: true,
  sortOrder: true,
  colour: true,
} as const;

type TCategoryRow = {
  id: string;
  parentId: string | null;
  name: string;
  sortOrder: number;
  colour: string | null;
};

function notFound(): AppError {
  return new AppError(404, 'request.not_found', 'We could not find that.');
}

/**
 * Tells every screen of every branch which menu parts changed, so they ask for them again. The menu
 * is one for the business and a price can be set for another branch, so each branch gets its own
 * event (its own number, for catching up after a dropped connection).
 */
export async function announceMenuChanged(
  tx: TTx,
  actor: IStaffContext,
  entityId: string,
  payload: IMenuChangedPayload,
): Promise<void> {
  const mine = await tx.branch.findFirstOrThrow({
    where: { id: actor.branchId },
    select: { businessId: true },
  });
  const branches = await tx.branch.findMany({
    where: { businessId: mine.businessId, deletedAt: null },
    select: { id: true },
    orderBy: { id: 'asc' },
  });

  for (const branch of branches) {
    await saveAndEmitEvent(tx, {
      branchId: branch.id,
      type: 'menu.changed',
      entity: payload.kind,
      entityId,
      payload,
      userId: actor.staffId,
    });
  }
}

async function readRows(db: TDb | TTx): Promise<TCategoryRow[]> {
  return db.category.findMany({
    where: { deletedAt: null },
    select: categorySelect,
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
  });
}

async function toCategories(
  db: TDb | TTx,
  rows: TCategoryRow[],
): Promise<ICategory[]> {
  const translations = await readTranslations(
    db,
    TRANSLATION_ENTITY.category,
    rows.map((row) => row.id),
  );

  return rows.map((row) => ({
    ...row,
    translations: (translations.get(row.id) ?? []).map(
      ({ language, value }) => ({ language, value }),
    ),
  }));
}

export async function listCategories(db: TDb): Promise<ICategory[]> {
  return toCategories(db, await readRows(db));
}

async function readCategory(db: TDb | TTx, id: string): Promise<ICategory> {
  const row = await db.category.findFirst({
    where: { id, deletedAt: null },
    select: categorySelect,
  });

  if (!row) throw notFound();

  const [category] = await toCategories(db, [row]);

  return category!;
}

/** The ids of a category and everything below it. */
export function getSubtreeIds(rows: TCategoryRow[], id: string): string[] {
  const found = [id];

  for (let i = 0; i < found.length; i += 1) {
    for (const row of rows) {
      if (row.parentId === found[i]) found.push(row.id);
    }
  }

  return found;
}

function getDepthOf(rows: TCategoryRow[], id: string | null): number {
  const byId = new Map(rows.map((row) => [row.id, row]));
  let depth = 0;
  let current = id;

  // The loop count guards against a loop that should never be in the data
  while (current && depth <= rows.length) {
    depth += 1;
    current = byId.get(current)?.parentId ?? null;
  }

  return depth;
}

function getHeightOf(rows: TCategoryRow[], id: string): number {
  const children = rows.filter((row) => row.parentId === id);

  return 1 + Math.max(0, ...children.map((c) => getHeightOf(rows, c.id)));
}

function cycleError(): AppError {
  return new AppError(
    400,
    'menu.category_cycle',
    `A category cannot go inside itself, or deeper than ${MAX_CATEGORY_DEPTH} levels.`,
    { depth: MAX_CATEGORY_DEPTH },
  );
}

/** Checks the new parent: it exists, is not the category or below it, and the tree stays shallow. */
function checkParent(
  rows: TCategoryRow[],
  id: string,
  parentId: string | null,
): void {
  if (parentId === null) return;

  if (!rows.some((row) => row.id === parentId)) {
    throw new AppError(
      400,
      'menu.unknown_reference',
      'The parent category does not exist.',
      { field: 'parentId' },
    );
  }

  const below = getSubtreeIds(rows, id);
  const height = rows.some((row) => row.id === id) ? getHeightOf(rows, id) : 1;

  if (below.includes(parentId)) throw cycleError();

  if (getDepthOf(rows, parentId) + height > MAX_CATEGORY_DEPTH) {
    throw cycleError();
  }
}

/** Where a category goes at the end of its new siblings. */
function nextSortOrder(rows: TCategoryRow[], parentId: string | null): number {
  const siblings = rows.filter((row) => row.parentId === parentId);

  return Math.max(-1, ...siblings.map((row) => row.sortOrder)) + 1;
}

function toTranslationRows(body: TSaveCategoryBody) {
  return body.translations.map((row) => ({
    language: row.language,
    field: 'name' as const,
    value: row.value,
  }));
}

/** Adds a category at the end of its siblings. The id comes from the device. */
export async function createCategory(
  db: TDb,
  actor: IStaffContext,
  body: TSaveCategoryBody,
): Promise<ICategory> {
  return runInTransaction(db, async (tx) => {
    const taken = await tx.category.findUnique({
      where: { id: body.id },
      select: { id: true },
    });

    if (taken) {
      throw new AppError(
        409,
        'request.conflict',
        'Someone else changed this. Please check and try again.',
      );
    }

    const rows = await readRows(tx);

    checkParent(rows, body.id, body.parentId);
    await tx.category.create({
      data: {
        id: body.id,
        parentId: body.parentId,
        name: body.name,
        colour: body.colour,
        sortOrder: nextSortOrder(rows, body.parentId),
      },
    });
    await replaceTranslations(
      tx,
      TRANSLATION_ENTITY.category,
      body.id,
      toTranslationRows(body),
    );

    const after = await readCategory(tx, body.id);

    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'category',
      entityId: body.id,
      action: 'category.save',
      userId: actor.staffId,
      after,
    });
    await announceMenuChanged(tx, actor, body.id, {
      kind: 'category',
      ids: [body.id],
    });

    return after;
  });
}

/**
 * Renames, recolours, translates or moves a category. A move puts it last under its new parent. The
 * body's id is the category to change: the route puts the id from the path there.
 */
export async function updateCategory(
  db: TDb,
  actor: IStaffContext,
  body: TSaveCategoryBody,
): Promise<ICategory> {
  const id = body.id;

  return runInTransaction(db, async (tx) => {
    const before = await readCategory(tx, id);
    const rows = await readRows(tx);
    const moved = before.parentId !== body.parentId;

    checkParent(rows, id, body.parentId);
    await tx.category.update({
      where: { id },
      data: {
        parentId: body.parentId,
        name: body.name,
        colour: body.colour,
        ...(moved
          ? { sortOrder: nextSortOrder(rows, body.parentId) }
          : undefined),
      },
    });
    await replaceTranslations(
      tx,
      TRANSLATION_ENTITY.category,
      id,
      toTranslationRows(body),
    );

    const after = await readCategory(tx, id);

    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'category',
      entityId: id,
      action: 'category.save',
      userId: actor.staffId,
      before,
      after,
    });
    await announceMenuChanged(tx, actor, id, { kind: 'category', ids: [id] });

    return after;
  });
}

/** Puts the categories under one parent in a new order. The list must hold all of them. */
export async function reorderCategories(
  db: TDb,
  actor: IStaffContext,
  body: TReorderCategoriesBody,
): Promise<ICategory[]> {
  return runInTransaction(db, async (tx) => {
    const rows = await readRows(tx);
    const siblings = rows.filter((row) => row.parentId === body.parentId);
    const sameSet =
      siblings.length === body.ids.length &&
      siblings.every((row) => body.ids.includes(row.id));

    if (!sameSet) {
      throw new AppError(
        409,
        'request.conflict',
        'Someone else changed this. Please check and try again.',
      );
    }

    for (const [index, id] of body.ids.entries()) {
      await tx.category.update({ where: { id }, data: { sortOrder: index } });
    }

    const after = await toCategories(tx, await readRows(tx));

    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'category',
      entityId: body.parentId ?? 'top',
      action: 'category.reorder',
      userId: actor.staffId,
      before: siblings.map((row) => row.id),
      after: body.ids,
    });
    await announceMenuChanged(tx, actor, body.parentId ?? 'top', {
      kind: 'category',
      ids: body.ids,
    });

    return after;
  });
}

/** Removes a category (kept in the database as deleted). One with dishes or sub-categories is refused. */
export async function deleteCategory(
  db: TDb,
  actor: IStaffContext,
  id: string,
): Promise<void> {
  await runInTransaction(db, async (tx) => {
    const before = await readCategory(tx, id);
    const children = await tx.category.count({
      where: { parentId: id, deletedAt: null },
    });
    const items = await tx.menuItem.count({
      where: { categoryId: id, deletedAt: null },
    });

    if (children > 0 || items > 0) {
      throw new AppError(
        409,
        'menu.category_not_empty',
        'This category still has dishes or sub-categories. Move them first.',
        { items, categories: children },
      );
    }

    await tx.category.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await removeTranslations(tx, TRANSLATION_ENTITY.category, id);
    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'category',
      entityId: id,
      action: 'category.delete',
      userId: actor.staffId,
      before,
    });
    await announceMenuChanged(tx, actor, id, { kind: 'category', ids: [id] });
  });
}
