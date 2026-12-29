import {
  calculatePercentOfAmount,
  type IOrder,
  type TDiscountLimit,
  type TDiscountType,
} from '@savora/shared';

import type { TTx } from '../../lib/transaction';
import type { TDb } from '../../lib/db';
import { readDiscountLimits } from '../settings/settings.service';

/**
 * Whether one person's limit covers every discount on the bill together, so discounting dish
 * after dish can't get past it. Each percent is within the percent limit, the flat amounts are
 * within the flat limit, and all of it is within the percent limit of the bill.
 */
export function isBillWithinLimit(
  limit: TDiscountLimit | undefined,
  order: IOrder,
): boolean {
  const { discounts } = order;

  if (discounts.length === 0) return true;
  if (!limit) return false;

  const percents = discounts.filter((row) => row.type === 'percent');
  const flatPaise = sumOf(discounts, 'flat');
  // Each percent discount rounds on its own, by up to a paisa
  const allowedPaise =
    calculatePercentOfAmount(order.totals.subtotalPaise, limit.maxPercentBp) +
    percents.length;

  return (
    percents.every((row) => row.value <= limit.maxPercentBp) &&
    (limit.maxFlatPaise === null || flatPaise <= limit.maxFlatPaise) &&
    order.totals.discountPaise <= allowedPaise
  );
}

function sumOf(discounts: IOrder['discounts'], type: TDiscountType): number {
  return discounts
    .filter((row) => row.type === type)
    .reduce((sum, row) => sum + row.amountPaise, 0);
}

/** The limit of each of these people's roles. A role with no limit saved has none. */
export async function readLimitsOf(
  db: TDb | TTx,
  branchId: string,
  staffIds: string[],
): Promise<(TDiscountLimit | undefined)[]> {
  const limits = await readDiscountLimits(db, branchId);
  const people = await db.staff.findMany({
    where: { id: { in: staffIds } },
    select: { roleId: true },
  });

  return people.map((person) => limits[person.roleId]);
}
