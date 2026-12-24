import { WEEKDAYS, type TServing, type TWeekday } from '@savora/shared';

import type { Prisma } from '../../generated/prisma/client';
import type { TTx } from '../../lib/transaction';

// How a dish's serving days and times are stored: one number for the days (Monday is 1, Sunday is
// 64) and one row for each time.

/** What a query selects to build a `serving`. */
export const servingSelect = {
  servingDays: true,
  servingTimes: {
    where: { deletedAt: null },
    select: { name: true, startTime: true, endTime: true },
    orderBy: { sortOrder: 'asc' },
  },
} satisfies Prisma.MenuItemSelect;

export function toServing(row: {
  servingDays: number;
  servingTimes: { name: string; startTime: string; endTime: string }[];
}): TServing {
  return {
    times: row.servingTimes.map((time) => ({
      name: time.name,
      from: time.startTime,
      to: time.endTime,
    })),
    days: WEEKDAYS.filter((_, index) => row.servingDays & (1 << index)),
  };
}

export function toServingDays(days: readonly TWeekday[]): number {
  return days.reduce((mask, day) => mask | (1 << WEEKDAYS.indexOf(day)), 0);
}

/** Makes the item's times exactly the ones given, in their order. */
export async function syncServingTimes(
  tx: TTx,
  itemId: string,
  times: TServing['times'],
): Promise<void> {
  // Nothing points at these rows, so each place in the list keeps its row
  for (const [sortOrder, time] of times.entries()) {
    const data = {
      name: time.name,
      startTime: time.from,
      endTime: time.to,
      deletedAt: null,
    };

    await tx.itemServingTime.upsert({
      where: { itemId_sortOrder: { itemId, sortOrder } },
      create: { itemId, sortOrder, ...data },
      update: data,
    });
  }

  await tx.itemServingTime.updateMany({
    where: { itemId, deletedAt: null, sortOrder: { gte: times.length } },
    data: { deletedAt: new Date() },
  });
}
