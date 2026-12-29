import type { TDiscountLimit } from '@savora/shared';

import type { TDb } from '../../lib/db';
import type { TTx } from '../../lib/transaction';
import { readDiscountLimits } from '../settings/settings.service';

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
