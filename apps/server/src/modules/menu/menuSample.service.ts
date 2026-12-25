import {
  DEFAULT_TAX_SETUP,
  newId,
  taxSetupSchema,
  type IImportResult,
  type IStaffContext,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import { clearCatalogueCache } from '../../lib/catalogueCache';
import type { TDb } from '../../lib/db';
import { safeJson } from '../../lib/safeJson';
import { ensureMainStation } from '../../lib/stations';
import { ensureTaxRate } from '../../lib/taxRates';
import { afterCommit, runInTransaction, type TTx } from '../../lib/transaction';
import { announceMenuChanged } from './categories.service';
import { SOUTH_INDIAN_MENU } from './sampleMenu.data';

/** The rate the sample dishes get: 5% for a shop that charges GST, else 0%. */
async function pickTaxRate(tx: TTx, branchId: string): Promise<string> {
  const setting = await tx.setting.findFirst({
    where: { branchId, key: 'tax.setup', deletedAt: null },
    select: { value: true },
  });
  const saved = taxSetupSchema.safeParse(safeJson(setting?.value));
  const scheme = saved.data?.gstScheme ?? DEFAULT_TAX_SETUP.gstScheme;

  return ensureTaxRate(tx, scheme === 'regular' ? 500 : 0);
}

/** The ids of the sample's categories. A top category with the same name is used, not doubled. */
async function ensureCategories(tx: TTx): Promise<Map<string, string>> {
  const existing = await tx.category.findMany({
    where: { deletedAt: null, parentId: null },
    select: { id: true, name: true, sortOrder: true },
  });
  const ids = new Map<string, string>();
  let sortOrder = Math.max(-1, ...existing.map((c) => c.sortOrder));

  for (const { category } of SOUTH_INDIAN_MENU) {
    const found = existing.find(
      (c) => c.name.toLowerCase() === category.toLowerCase(),
    );
    const id = found?.id ?? newId();

    if (!found) {
      sortOrder += 1;
      await tx.category.create({ data: { id, name: category, sortOrder } });
    }

    ids.set(category, id);
  }

  return ids;
}

/**
 * Puts the sample menu into an empty menu. A menu that already has a dish is left as it is and
 * the answer is null, so the sample can never change a price the owner set.
 */
export async function addSampleMenu(
  tx: TTx,
  by: { branchId: string; staffId?: string },
): Promise<IImportResult | null> {
  if ((await tx.menuItem.count({ where: { deletedAt: null } })) > 0) {
    return null;
  }

  // Setup adds it without a live event, so the kept catalogue is dropped here too
  afterCommit(tx, () => clearCatalogueCache());

  const taxRateId = await pickTaxRate(tx, by.branchId);
  const stationId = await ensureMainStation(tx, by.branchId);
  const categoryIds = await ensureCategories(tx);
  const items = SOUTH_INDIAN_MENU.flatMap(({ category, dishes }) =>
    dishes.map(([code, name, pricePaise]) => ({
      id: newId(),
      categoryId: categoryIds.get(category)!,
      code,
      name,
      pricePaise,
    })),
  );

  await tx.menuItem.createMany({
    data: items.map(({ pricePaise: _price, ...item }) => ({
      ...item,
      taxRateId,
      stationId,
      foodType: 'veg' as const,
    })),
  });
  await tx.itemVariant.createMany({
    data: items.map((item) => ({
      itemId: item.id,
      name: 'Regular',
      pricePaise: item.pricePaise,
      isDefault: true,
      sortOrder: 0,
    })),
  });

  const result = { created: items.length, updated: 0, skipped: 0 };

  await writeAuditLog(tx, {
    branchId: by.branchId,
    entity: 'menu_import',
    entityId: by.branchId,
    action: 'menu.sample',
    userId: by.staffId,
    after: { ...result, template: 'south_indian' },
  });

  return result;
}

export async function loadSampleMenu(
  db: TDb,
  actor: IStaffContext,
): Promise<IImportResult> {
  return runInTransaction(db, async (tx) => {
    const result = await addSampleMenu(tx, actor);

    if (!result) {
      throw new AppError(
        409,
        'menu.not_empty',
        'The menu already has dishes. The sample is only for an empty menu.',
      );
    }

    await announceMenuChanged(tx, actor, actor.branchId, {
      kind: 'catalogue',
      ids: [],
    });

    return result;
  });
}
