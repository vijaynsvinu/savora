import type {
  IMenuItemDetail,
  IStaffContext,
  TSaveItemPricingBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { announceMenuChanged } from './categories.service';
import { readMenuItem } from './menuItems.service';

function unknownReference(field: string): AppError {
  return new AppError(
    400,
    'menu.unknown_reference',
    'Something you picked does not exist any more.',
    { field },
  );
}

/** What the audit row keeps of a dish's pricing, before and after a save. */
function pricingOf(item: IMenuItemDetail) {
  return {
    addonGroupIds: item.addonGroupIds,
    overrides: item.overrides,
    hiddenInBranchIds: item.hiddenInBranchIds,
  };
}

function overrideKey(
  variantId: string,
  branchId: string | null,
  orderType: string | null,
): string {
  return `${variantId}|${branchId}|${orderType}`;
}

async function checkReferences(
  tx: TTx,
  actor: IStaffContext,
  item: IMenuItemDetail,
  body: TSaveItemPricingBody,
): Promise<void> {
  const variantIds = new Set(item.variants.map((v) => v.id));

  if (body.overrides.some((o) => !variantIds.has(o.variantId))) {
    throw unknownReference('variantId');
  }

  // One menu for the business, so a price may be set for any branch of this business
  const mine = await tx.branch.findFirstOrThrow({
    where: { id: actor.branchId },
    select: { businessId: true },
  });
  const branches = await tx.branch.findMany({
    where: { businessId: mine.businessId, deletedAt: null },
    select: { id: true },
  });
  const branchIds = new Set(branches.map((b) => b.id));

  if (body.overrides.some((o) => o.branchId && !branchIds.has(o.branchId))) {
    throw unknownReference('branchId');
  }

  if (body.hiddenInBranchIds.some((id) => !branchIds.has(id))) {
    throw unknownReference('hiddenInBranchIds');
  }

  const groups = await tx.addonGroup.count({
    where: { id: { in: body.addonGroupIds }, deletedAt: null },
  });

  if (groups !== body.addonGroupIds.length) {
    throw unknownReference('addonGroupIds');
  }
}

async function syncAddonLinks(
  tx: TTx,
  itemId: string,
  groupIds: string[],
): Promise<void> {
  await tx.itemAddonGroup.updateMany({
    where: { itemId, deletedAt: null, groupId: { notIn: groupIds } },
    data: { deletedAt: new Date() },
  });

  for (const [index, groupId] of groupIds.entries()) {
    await tx.itemAddonGroup.upsert({
      where: { itemId_groupId: { itemId, groupId } },
      create: { itemId, groupId, sortOrder: index },
      update: { sortOrder: index, deletedAt: null },
    });
  }
}

/** Makes the dish's prices exactly the ones in the body. A price that is not listed is removed. */
async function syncOverrides(
  tx: TTx,
  item: IMenuItemDetail,
  overrides: TSaveItemPricingBody['overrides'],
): Promise<void> {
  const variantIds = item.variants.map((v) => v.id);
  const existing = await tx.priceOverride.findMany({
    where: { variantId: { in: variantIds }, deletedAt: null },
    select: { id: true, variantId: true, branchId: true, orderType: true },
  });
  const wanted = new Map(
    overrides.map((o) => [
      overrideKey(o.variantId, o.branchId, o.orderType),
      o,
    ]),
  );
  const kept = new Set<string>();
  const now = new Date();

  for (const row of existing) {
    const key = overrideKey(row.variantId, row.branchId, row.orderType);
    const next = wanted.get(key);

    if (next && !kept.has(key)) {
      kept.add(key);
      await tx.priceOverride.update({
        where: { id: row.id },
        data: { pricePaise: next.pricePaise },
      });
    } else {
      await tx.priceOverride.update({
        where: { id: row.id },
        data: { deletedAt: now },
      });
    }
  }

  for (const [key, next] of wanted) {
    if (kept.has(key)) continue;

    await tx.priceOverride.create({
      data: {
        variantId: next.variantId,
        branchId: next.branchId,
        orderType: next.orderType,
        pricePaise: next.pricePaise,
      },
    });
  }
}

async function syncHidden(
  tx: TTx,
  itemId: string,
  hiddenInBranchIds: string[],
): Promise<void> {
  // A row is kept when a branch shows the dish again: sold out marks live in the same row
  await tx.branchItem.updateMany({
    where: { itemId, deletedAt: null, branchId: { notIn: hiddenInBranchIds } },
    data: { isHidden: false },
  });

  for (const branchId of hiddenInBranchIds) {
    await tx.branchItem.upsert({
      where: { branchId_itemId: { branchId, itemId } },
      create: { branchId, itemId, isHidden: true },
      update: { isHidden: true, deletedAt: null },
    });
  }
}

/** Saves which add-on groups a dish offers, its prices by branch and order type, and where it is hidden. */
export async function saveItemPricing(
  db: TDb,
  actor: IStaffContext,
  itemId: string,
  body: TSaveItemPricingBody,
): Promise<IMenuItemDetail> {
  return runInTransaction(db, async (tx) => {
    const before = await readMenuItem(tx, itemId);

    await checkReferences(tx, actor, before, body);
    await syncAddonLinks(tx, itemId, body.addonGroupIds);
    await syncOverrides(tx, before, body.overrides);
    await syncHidden(tx, itemId, body.hiddenInBranchIds);

    const after = await readMenuItem(tx, itemId);

    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'menu_item',
      entityId: itemId,
      action: 'menu_item.pricing',
      userId: actor.staffId,
      before: pricingOf(before),
      after: pricingOf(after),
    });
    await announceMenuChanged(tx, actor, itemId, {
      kind: 'item',
      ids: [itemId],
    });

    return after;
  });
}
