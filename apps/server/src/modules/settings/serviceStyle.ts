import {
  getEndOfBusinessDay,
  isOrderTypeOffered,
  OPEN_ORDER_STATUSES,
  type TServiceStyle,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { getPeriodKey, setNumber } from '../../lib/numbering';
import type { TTx } from '../../lib/transaction';

// What changing the service style has to check and carry over, inside the save.

/** Token and parcel bills share one series, for each day or one that never restarts. */
export function getTokenSeries(
  branchId: string,
  tokens: TServiceStyle['tokens'],
  now: Date = new Date(),
) {
  return {
    branchId,
    series: 'token' as const,
    periodKey: getPeriodKey(tokens.restartDaily ? 'day' : 'never', now),
  };
}

/** A held bill is still open. */
async function assertNoOpenTableBills(tx: TTx, branchId: string) {
  const open = await tx.order.findMany({
    where: {
      branchId,
      orderType: 'table',
      status: { in: [...OPEN_ORDER_STATUSES] },
      deletedAt: null,
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true, table: { select: { label: true } } },
  });

  if (open.length > 0) {
    throw new AppError(
      409,
      'service_style.open_tables',
      'Close the open table bills before turning tables off.',
      {
        orders: open.map((order) => ({
          orderId: order.id,
          tableLabel: order.table?.label,
        })),
      },
    );
  }
}

/** The highest token given since the branch's midnight, or 0. */
async function findHighestTokenToday(
  tx: TTx,
  branchId: string,
): Promise<number> {
  const dayStart = new Date(
    getEndOfBusinessDay(new Date()).getTime() - 24 * 60 * 60_000,
  );
  const { _max } = await tx.order.aggregate({
    where: { branchId, createdAt: { gte: dayStart } },
    _max: { tokenNo: true },
  });

  return _max.tokenNo ?? 0;
}

export async function applyServiceStyleChange(
  tx: TTx,
  branchId: string,
  was: TServiceStyle,
  next: TServiceStyle,
): Promise<void> {
  if (
    isOrderTypeOffered(was.style, 'table') &&
    !isOrderTypeOffered(next.style, 'table')
  ) {
    await assertNoOpenTableBills(tx, branchId);
  }

  // The series switched to may hold an old count, so it is set to where today's tokens are
  if (was.tokens.restartDaily !== next.tokens.restartDaily) {
    await setNumber(
      tx,
      getTokenSeries(branchId, next.tokens),
      await findHighestTokenToday(tx, branchId),
    );
  }
}
