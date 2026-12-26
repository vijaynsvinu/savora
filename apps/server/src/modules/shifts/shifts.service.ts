import type {
  ICurrentShift,
  IShift,
  IShiftOpened,
  IStaffContext,
  TOpenShiftBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { runInTransaction, type TTx } from '../../lib/transaction';

const SHIFT_FIELDS = {
  id: true,
  openedAt: true,
  openingCashPaise: true,
  openingNote: true,
  openedBy: { select: { id: true, name: true } },
} as const;

interface IShiftRow {
  id: string;
  openedAt: Date;
  openingCashPaise: number;
  openingNote: string | null;
  openedBy: { id: string; name: string };
}

function toShift({ openedAt, openingNote, ...row }: IShiftRow): IShift {
  return { ...row, openedAt: openedAt.toISOString(), note: openingNote };
}

/** The branch's open shift, if there is one. A new bill needs it (4.1b). */
export async function findOpenShift(
  db: TDb | TTx,
  branchId: string,
): Promise<IShift | null> {
  const row = await db.shift.findFirst({
    where: { branchId, closedAt: null, deletedAt: null },
    select: SHIFT_FIELDS,
  });

  return row ? toShift(row) : null;
}

export async function getCurrentShift(
  db: TDb,
  branchId: string,
): Promise<ICurrentShift> {
  return { shift: await findOpenShift(db, branchId) };
}

/**
 * Every counter of the branch shares one drawer, so only one shift is open at a time. The check and
 * the new row are in one transaction, and SQLite has one writer, so two counters cannot both open.
 */
export async function openShift(
  db: TDb,
  actor: IStaffContext,
  body: TOpenShiftBody,
): Promise<IShift> {
  const { branchId, staffId } = actor;
  const { openingCashPaise } = body;

  return runInTransaction(db, async (tx) => {
    if (await findOpenShift(tx, branchId)) {
      throw new AppError(409, 'shift.already_open', 'A shift is already open.');
    }

    const shift = toShift(
      await tx.shift.create({
        data: {
          branchId,
          openedById: staffId,
          openingCashPaise,
          openingNote: body.note || null,
          expectedCashPaise: openingCashPaise,
        },
        select: SHIFT_FIELDS,
      }),
    );
    const payload: IShiftOpened = {
      shiftId: shift.id,
      openedByName: shift.openedBy.name,
      openingCashPaise,
    };

    await writeAuditLog(tx, {
      branchId,
      entity: 'shift',
      entityId: shift.id,
      action: 'shift.open',
      userId: staffId,
      after: shift,
    });
    await saveAndEmitEvent(tx, {
      branchId,
      type: 'shift.opened',
      entity: 'shift',
      entityId: shift.id,
      payload,
      userId: staffId,
    });

    return shift;
  });
}
