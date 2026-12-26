import {
  TABLE_SIZES,
  tableShapeSchema,
  type IFloorPlan,
  type IStaffContext,
  type TSaveFloorPlanBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { runInTransaction, type TTx } from '../../lib/transaction';

const AREA_FIELDS = { id: true, name: true, sortOrder: true } as const;

const TABLE_FIELDS = {
  id: true,
  areaId: true,
  label: true,
  seats: true,
  shape: true,
  x: true,
  y: true,
  width: true,
  height: true,
} as const;

async function readPlan(
  db: TDb | TTx,
  branchId: string,
  version: number,
): Promise<IFloorPlan> {
  const where = { branchId, deletedAt: null };
  const areas = await db.diningArea.findMany({
    where,
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: AREA_FIELDS,
  });
  const tables = await db.diningTable.findMany({
    where,
    orderBy: { id: 'asc' },
    select: TABLE_FIELDS,
  });

  return {
    version,
    areas: areas.map((area) => ({
      ...area,
      tables: tables
        .filter((table) => table.areaId === area.id)
        .map(({ areaId: _areaId, shape, ...table }) => ({
          ...table,
          shape: tableShapeSchema.parse(shape),
        })),
    })),
  };
}

export async function getFloorPlan(
  db: TDb,
  branchId: string,
): Promise<IFloorPlan> {
  // The version first: a save landing in between makes it old, and the next save is refused
  const branch = await db.branch.findUniqueOrThrow({
    where: { id: branchId },
    select: { layoutVersion: true },
  });

  return readPlan(db, branchId, branch.layoutVersion);
}

/**
 * Takes the next version, which only one of two editors can do. It is the first write of the save,
 * so everything read after it is what the editor was shown.
 */
async function claimVersion(
  tx: TTx,
  branchId: string,
  version: number,
): Promise<void> {
  const claimed = await tx.branch.updateMany({
    where: { id: branchId, layoutVersion: version },
    data: { layoutVersion: { increment: 1 } },
  });

  if (claimed.count !== 1) {
    throw new AppError(
      409,
      'layout.changed',
      'Someone else changed the floor plan. Reload it and make your changes again.',
    );
  }
}

/** An id the editor sent must be new, or this branch's own (a removed one comes back). */
function assertOwnIds(rows: { branchId: string }[], branchId: string): void {
  if (rows.some((row) => row.branchId !== branchId)) {
    throw new AppError(
      409,
      'request.id_reused',
      'This was already sent with different details. Start the change again.',
    );
  }
}

function assertNoGuests(
  removed: {
    id: string;
    label: string;
    status: string;
    currentOrderId: string | null;
  }[],
): void {
  const inUse = removed.filter(
    (table) => table.status !== 'free' || table.currentOrderId !== null,
  );

  if (inUse.length > 0) {
    throw new AppError(
      409,
      'table.in_use',
      'A table with guests cannot be removed.',
      { tables: inUse.map(({ id, label }) => ({ id, label })) },
    );
  }
}

/**
 * Saves the editor's whole plan: what is new is made, what differs is changed, and what is left out
 * is removed. A table's status and order are never touched.
 */
export async function saveFloorPlan(
  db: TDb,
  actor: IStaffContext,
  body: TSaveFloorPlanBody,
): Promise<IFloorPlan> {
  const { branchId } = actor;
  const areas = body.areas.map(({ tables: _tables, ...area }) => area);
  const tables = body.areas.flatMap((area) =>
    area.tables.map((table) => ({
      ...table,
      ...TABLE_SIZES[table.shape],
      areaId: area.id,
    })),
  );
  const areaIds = areas.map((area) => area.id);
  const tableIds = tables.map((table) => table.id);

  return runInTransaction(db, async (tx) => {
    await claimVersion(tx, branchId, body.version);

    const before = await readPlan(tx, branchId, body.version);
    const knownAreas = await tx.diningArea.findMany({
      where: { id: { in: areaIds } },
    });
    const knownTables = await tx.diningTable.findMany({
      where: { id: { in: tableIds } },
    });

    assertOwnIds([...knownAreas, ...knownTables], branchId);

    const removedTables = await tx.diningTable.findMany({
      where: { branchId, deletedAt: null, id: { notIn: tableIds } },
    });

    assertNoGuests(removedTables);

    for (const area of areas) {
      const known = knownAreas.find((row) => row.id === area.id);

      if (!known) {
        await tx.diningArea.create({ data: { ...area, branchId } });
      } else if (
        known.deletedAt ||
        known.name !== area.name ||
        known.sortOrder !== area.sortOrder
      ) {
        await tx.diningArea.update({
          where: { id: area.id },
          data: { name: area.name, sortOrder: area.sortOrder, deletedAt: null },
        });
      }
    }

    for (const table of tables) {
      const known = knownTables.find((row) => row.id === table.id);
      const { id, ...fields } = table;

      if (!known) {
        await tx.diningTable.create({ data: { id, ...fields, branchId } });
        continue;
      }

      const isSame =
        !known.deletedAt &&
        Object.entries(fields).every(
          ([key, value]) => known[key as keyof typeof fields] === value,
        );

      if (!isSame) {
        await tx.diningTable.update({
          where: { id },
          data: { ...fields, deletedAt: null },
        });
      }
    }

    const now = new Date();

    await tx.diningTable.updateMany({
      where: { id: { in: removedTables.map((table) => table.id) } },
      data: { deletedAt: now },
    });
    await tx.diningArea.updateMany({
      where: { branchId, deletedAt: null, id: { notIn: areaIds } },
      data: { deletedAt: now },
    });

    const after = await readPlan(tx, branchId, body.version + 1);

    await writeAuditLog(tx, {
      branchId,
      entity: 'floor_plan',
      entityId: branchId,
      action: 'layout.save',
      userId: actor.staffId,
      before,
      after,
    });
    await saveAndEmitEvent(tx, {
      branchId,
      type: 'layout.saved',
      entity: 'floor_plan',
      entityId: branchId,
      payload: after,
      userId: actor.staffId,
    });

    return after;
  });
}
