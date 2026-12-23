import type { TMenuLanguage, TMenuTranslationField } from '@savora/shared';

import type { TDb } from '../../lib/db';
import type { TTx } from '../../lib/transaction';

/** What a translation row points at. One table serves categories now, and add-ons and combos later. */
export const TRANSLATION_ENTITY = {
  category: 'category',
  item: 'menu_item',
} as const;

export type TTranslationEntity =
  (typeof TRANSLATION_ENTITY)[keyof typeof TRANSLATION_ENTITY];

export interface ITranslationRow {
  language: TMenuLanguage;
  field: TMenuTranslationField;
  value: string;
}

/** The live translations of many owners at once, grouped by owner id. */
export async function readTranslations(
  db: TDb | TTx,
  entity: TTranslationEntity,
  entityIds: string[],
): Promise<Map<string, ITranslationRow[]>> {
  const rows = await db.translation.findMany({
    where: { entity, entityId: { in: entityIds }, deletedAt: null },
    select: { entityId: true, language: true, field: true, value: true },
    orderBy: [{ language: 'asc' }, { field: 'asc' }],
  });
  const byOwner = new Map<string, ITranslationRow[]>();

  for (const row of rows) {
    const list = byOwner.get(row.entityId) ?? [];

    list.push({
      language: row.language as TMenuLanguage,
      field: row.field as TMenuTranslationField,
      value: row.value,
    });
    byOwner.set(row.entityId, list);
  }

  return byOwner;
}

/**
 * Makes the owner's translations exactly `wanted`. A language that is listed is saved (a removed
 * row is brought back), and a live one that is not listed is removed.
 */
export async function replaceTranslations(
  tx: TTx,
  entity: TTranslationEntity,
  entityId: string,
  wanted: ITranslationRow[],
): Promise<void> {
  const keep = new Set(wanted.map((row) => `${row.language}:${row.field}`));

  for (const row of wanted) {
    await tx.translation.upsert({
      where: {
        entity_entityId_field_language: {
          entity,
          entityId,
          field: row.field,
          language: row.language,
        },
      },
      create: { entity, entityId, ...row },
      update: { value: row.value, deletedAt: null },
    });
  }

  const live = await tx.translation.findMany({
    where: { entity, entityId, deletedAt: null },
    select: { id: true, language: true, field: true },
  });
  const stale = live
    .filter((row) => !keep.has(`${row.language}:${row.field}`))
    .map((row) => row.id);

  if (stale.length > 0) {
    await tx.translation.updateMany({
      where: { id: { in: stale } },
      data: { deletedAt: new Date() },
    });
  }
}

/** Removes every translation of an owner that is being removed. */
export async function removeTranslations(
  tx: TTx,
  entity: TTranslationEntity,
  entityId: string,
): Promise<void> {
  await tx.translation.updateMany({
    where: { entity, entityId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
}
