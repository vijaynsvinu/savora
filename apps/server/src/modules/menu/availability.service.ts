import {
  getEndOfBusinessDay,
  isServedAt,
  type IDishAvailabilityPayload,
  type IItemAvailability,
  type IStaffContext,
  type TSetAvailabilityBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { logger } from '../../lib/logger';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { servingSelect, toServing } from './serving';

const ONE_HOUR_MS = 60 * 60 * 1000;

const availabilitySelect = {
  itemId: true,
  isAvailable: true,
  unavailableUntil: true,
  availabilityChangedAt: true,
  availabilityChangedById: true,
  updatedAt: true,
} as const;

interface IAvailabilityRow {
  itemId: string;
  isAvailable: boolean;
  unavailableUntil: Date | null;
  availabilityChangedAt: Date | null;
  availabilityChangedById: string | null;
  updatedAt: Date;
}

function toAvailability(row: IAvailabilityRow): IItemAvailability {
  return {
    itemId: row.itemId,
    isAvailable: row.isAvailable,
    unavailableUntil: row.unavailableUntil?.toISOString() ?? null,
    changedBy: row.availabilityChangedById,
    changedAt: (row.availabilityChangedAt ?? row.updatedAt).toISOString(),
  };
}

function toPayload(row: IAvailabilityRow): IDishAvailabilityPayload {
  return {
    itemId: row.itemId,
    isAvailable: row.isAvailable,
    unavailableUntil: row.unavailableUntil?.toISOString() ?? null,
  };
}

/** A dish whose off-time has passed counts as on, even before the one-minute job has noticed. */
function isOffAt(row: IAvailabilityRow, now: Date): boolean {
  if (row.isAvailable) return false;

  return (
    !row.unavailableUntil || row.unavailableUntil.getTime() > now.getTime()
  );
}

/** When a dish switched off at `now` comes back, or null for "until someone turns it on". */
function resolveOffUntil(
  until: TSetAvailabilityBody['until'],
  now: Date,
): Date | null {
  if (until === 'one_hour') return new Date(now.getTime() + ONE_HOUR_MS);
  if (until === 'end_of_day') return getEndOfBusinessDay(now);

  return null;
}

async function saveSwitch(
  tx: TTx,
  branchId: string,
  itemId: string,
  data: {
    isAvailable: boolean;
    unavailableUntil: Date | null;
    changedAt: Date;
    changedById: string | null;
  },
  action: string,
): Promise<IAvailabilityRow> {
  const before = await tx.branchItem.findUnique({
    where: { branchId_itemId: { branchId, itemId } },
    select: availabilitySelect,
  });
  const values = {
    isAvailable: data.isAvailable,
    unavailableUntil: data.unavailableUntil,
    availabilityChangedAt: data.changedAt,
    availabilityChangedById: data.changedById,
    deletedAt: null,
  };
  const row = await tx.branchItem.upsert({
    where: { branchId_itemId: { branchId, itemId } },
    create: { branchId, itemId, ...values },
    update: values,
    select: availabilitySelect,
  });

  await writeAuditLog(tx, {
    branchId,
    entity: 'branch_item',
    entityId: itemId,
    action,
    userId: data.changedById,
    before: before ? toAvailability(before) : { isAvailable: true },
    after: toAvailability(row),
  });
  await saveAndEmitEvent(tx, {
    branchId,
    type: 'dish.availability',
    entity: 'menu_item',
    entityId: itemId,
    payload: toPayload(row),
    userId: data.changedById ?? undefined,
  });

  return row;
}

/** The dishes that are off right now in the signed-in person's branch. */
export async function listAvailability(
  db: TDb,
  actor: IStaffContext,
  now: Date = new Date(),
): Promise<IItemAvailability[]> {
  const rows = await db.branchItem.findMany({
    where: {
      branchId: actor.branchId,
      isAvailable: false,
      deletedAt: null,
      item: { deletedAt: null },
    },
    select: availabilitySelect,
    orderBy: [{ availabilityChangedAt: 'desc' }, { itemId: 'asc' }],
  });

  return rows.filter((row) => isOffAt(row, now)).map(toAvailability);
}

/** Turns one dish off (for an hour, the rest of the day, or until turned on) or back on. */
export async function setAvailability(
  db: TDb,
  actor: IStaffContext,
  itemId: string,
  body: TSetAvailabilityBody,
  now: Date = new Date(),
): Promise<IItemAvailability> {
  return runInTransaction(db, async (tx) => {
    const item = await tx.menuItem.findFirst({
      where: { id: itemId, deletedAt: null },
      select: { id: true },
    });

    if (!item) {
      throw new AppError(404, 'request.not_found', 'That dish was not found.');
    }

    const current = await tx.branchItem.findUnique({
      where: { branchId_itemId: { branchId: actor.branchId, itemId } },
      select: availabilitySelect,
    });

    // Turning on a dish that is already on changes nothing, so nothing is written or sent
    if (body.isAvailable && (!current || !isOffAt(current, now))) {
      return current
        ? toAvailability({
            ...current,
            isAvailable: true,
            unavailableUntil: null,
          })
        : {
            itemId,
            isAvailable: true,
            unavailableUntil: null,
            changedBy: null,
            changedAt: now.toISOString(),
          };
    }

    const row = await saveSwitch(
      tx,
      actor.branchId,
      itemId,
      {
        isAvailable: body.isAvailable,
        unavailableUntil: body.isAvailable
          ? null
          : resolveOffUntil(body.until, now),
        changedAt: now,
        changedById: actor.staffId,
      },
      body.isAvailable ? 'dish.turn_on' : 'dish.turn_off',
    );

    return toAvailability(row);
  });
}

/** Clears every switch of the branch, so every dish that was off is on again. */
export async function turnAllOn(
  db: TDb,
  actor: IStaffContext,
  now: Date = new Date(),
): Promise<IItemAvailability[]> {
  return runInTransaction(db, async (tx) => {
    const off = await tx.branchItem.findMany({
      where: { branchId: actor.branchId, isAvailable: false, deletedAt: null },
      select: { itemId: true },
      orderBy: { itemId: 'asc' },
    });
    const turnedOn: IItemAvailability[] = [];

    for (const { itemId } of off) {
      const row = await saveSwitch(
        tx,
        actor.branchId,
        itemId,
        {
          isAvailable: true,
          unavailableUntil: null,
          changedAt: now,
          changedById: actor.staffId,
        },
        'dish.turn_on',
      );

      turnedOn.push(toAvailability(row));
    }

    return turnedOn;
  });
}

/**
 * Turns back on every dish whose off-time has passed, and tells the branch. The one-minute job
 * calls this. Returns how many dishes came back (a dish someone changed in the meantime does not
 * count, and one that fails is logged and left for the next check).
 */
export async function turnBackOnDueDishes(
  db: TDb,
  now: Date = new Date(),
): Promise<number> {
  const due = await db.branchItem.findMany({
    where: {
      isAvailable: false,
      deletedAt: null,
      unavailableUntil: { lte: now },
    },
    select: { branchId: true, itemId: true },
    orderBy: [{ branchId: 'asc' }, { itemId: 'asc' }],
  });

  let turnedOn = 0;

  for (const { branchId, itemId } of due) {
    // One dish that fails must not keep the ones after it off: log it and go on to the next
    try {
      const changed = await turnBackOn(db, branchId, itemId, now);

      if (changed) turnedOn += 1;
    } catch (error) {
      logger.error(`Dish ${itemId} could not be turned back on.`, error);
    }
  }

  return turnedOn;
}

async function turnBackOn(
  db: TDb,
  branchId: string,
  itemId: string,
  now: Date,
): Promise<boolean> {
  return runInTransaction(db, async (tx) => {
    // Someone may have changed the switch since the list was read: only a dish that is still due
    // comes back, and a newer "off" stays off
    const current = await tx.branchItem.findUnique({
      where: { branchId_itemId: { branchId, itemId } },
      select: availabilitySelect,
    });

    if (
      !current ||
      current.isAvailable ||
      !current.unavailableUntil ||
      current.unavailableUntil.getTime() > now.getTime()
    ) {
      return false;
    }

    await saveSwitch(
      tx,
      branchId,
      itemId,
      {
        isAvailable: true,
        unavailableUntil: null,
        changedAt: now,
        changedById: null,
      },
      'dish.turn_on_by_clock',
    );

    return true;
  });
}

/** The dishes that must be on for this line: the dish, and for a combo its parts and the picks. */
async function readNeededItemIds(
  db: TDb | TTx,
  itemId: string,
  pickedOptionIds: readonly string[],
): Promise<string[]> {
  const [parts, options] = await Promise.all([
    db.comboComponent.findMany({
      where: { comboItemId: itemId, deletedAt: null },
      select: { variant: { select: { itemId: true } } },
    }),
    db.comboChoiceOption.findMany({
      where: {
        id: { in: [...pickedOptionIds] },
        deletedAt: null,
        group: { comboItemId: itemId },
      },
      select: { variant: { select: { itemId: true } } },
    }),
  ]);

  return [itemId, ...[...parts, ...options].map((row) => row.variant.itemId)];
}

/**
 * Billing and captain orders call this before they add a dish to a bill, so a phone whose screen is
 * out of date cannot sell what it should not: 409 `dish.unavailable` for a dish that is removed,
 * hidden in the branch, not on sale or sold out. A combo is also refused when a dish that is always
 * in it or one the guest picked is sold out. A part that is only hidden in the branch can still be
 * sold inside a combo. Outside the serving times of the dish or combo itself (not those of the dishes
 * in a combo) it is 409 `dish.not_served_now`. Whether the picks follow
 * the groups' rules is `checkComboPicks` in packages/shared.
 */
export async function assertDishAvailable(
  db: TDb | TTx,
  branchId: string,
  itemId: string,
  now: Date = new Date(),
  pickedOptionIds: readonly string[] = [],
  /** Dishes picked when the line was sold, whatever its options point at now. */
  pickedItemIds: readonly string[] = [],
): Promise<void> {
  const itemIds = [
    ...(await readNeededItemIds(db, itemId, pickedOptionIds)),
    ...pickedItemIds,
  ];
  const [item, rows] = await Promise.all([
    db.menuItem.findFirst({
      where: { id: itemId, deletedAt: null },
      select: { isOnSale: true, ...servingSelect },
    }),
    db.branchItem.findMany({
      where: { branchId, itemId: { in: itemIds }, deletedAt: null },
      select: { ...availabilitySelect, isHidden: true },
    }),
  ]);
  const off = rows.find((row) => isOffAt(row, now));
  const isHidden = rows.some((row) => row.itemId === itemId && row.isHidden);

  if (!item?.isOnSale || isHidden || off) {
    throw new AppError(
      409,
      'dish.unavailable',
      'This dish is sold out right now.',
      { itemId: off?.itemId ?? itemId },
    );
  }

  if (!isServedAt(toServing(item), now)) {
    throw new AppError(
      409,
      'dish.not_served_now',
      'This dish is not served at this time.',
      { itemId },
    );
  }
}
