import { isOrderTypeOffered, type TServiceStyle } from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { getPeriodKey, peekNextNumber, raiseNumber } from '../../lib/numbering';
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
      status: { in: ['open', 'held'] },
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

export async function applyServiceStyleChange(
  tx: TTx,
  branchId: string,
  was: TServiceStyle,
  next: TServiceStyle,
): Promise<void> {
  if (!isOrderTypeOffered(next.style, 'table')) {
    await assertNoOpenTableBills(tx, branchId);
  }

  // The other series takes over where this one is, so today's numbers are not given out again
  if (was.tokens.restartDaily !== next.tokens.restartDaily) {
    const left = getTokenSeries(branchId, was.tokens);

    await raiseNumber(
      tx,
      getTokenSeries(branchId, next.tokens),
      (await peekNextNumber(tx, left)) - 1,
    );
  }
}
