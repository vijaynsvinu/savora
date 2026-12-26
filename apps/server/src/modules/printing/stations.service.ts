import type {
  IStaffContext,
  IStation,
  IStationList,
  TSaveStationsBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { assertOwnIds } from '../../lib/ownIds';
import { runInTransaction, type TTx } from '../../lib/transaction';

async function readStations(
  db: TDb | TTx,
  branchId: string,
): Promise<IStation[]> {
  return db.station.findMany({
    where: { branchId, deletedAt: null },
    orderBy: { id: 'asc' },
    select: { id: true, name: true, printerId: true, backupPrinterId: true },
  });
}

export async function listStations(
  db: TDb,
  branchId: string,
): Promise<IStationList> {
  // The version first: a save landing in between makes it old, and the next save is refused
  const branch = await db.branch.findUniqueOrThrow({
    where: { id: branchId },
    select: { stationVersion: true },
  });

  return {
    version: branch.stationVersion,
    stations: await readStations(db, branchId),
  };
}

/** Takes the next version, which only one of two screens can do. */
async function claimVersion(
  tx: TTx,
  branchId: string,
  version: number,
): Promise<void> {
  const claimed = await tx.branch.updateMany({
    where: { id: branchId, stationVersion: version },
    data: { stationVersion: { increment: 1 } },
  });

  if (claimed.count !== 1) {
    throw new AppError(
      409,
      'request.conflict',
      'Someone else changed this. Please check and try again.',
    );
  }
}

/** A station that dishes are cooked at stays. */
async function assertNoDishes(tx: TTx, removedIds: string[]): Promise<void> {
  const dishes = await tx.menuItem.count({
    where: { deletedAt: null, stationId: { in: removedIds } },
  });

  if (dishes > 0) {
    throw new AppError(
      409,
      'station.in_use',
      'Dishes are still cooked at this station. Move them to another station first.',
      { items: dishes },
    );
  }
}

async function assertPrintersExist(
  tx: TTx,
  branchId: string,
  body: TSaveStationsBody,
): Promise<void> {
  const wanted = new Set(
    body.stations.flatMap((station) =>
      [station.printerId, station.backupPrinterId].filter((id) => id !== null),
    ),
  );
  const found = await tx.printer.count({
    where: { id: { in: [...wanted] }, branchId, deletedAt: null },
  });

  if (found !== wanted.size) {
    throw new AppError(404, 'request.not_found', 'Printer not found.');
  }
}

/** Saves the whole list of the branch's stations: one that is left out is removed. */
export async function saveStations(
  db: TDb,
  actor: IStaffContext,
  body: TSaveStationsBody,
): Promise<IStationList> {
  const { branchId } = actor;
  const ids = body.stations.map((station) => station.id);

  return runInTransaction(db, async (tx) => {
    await claimVersion(tx, branchId, body.version);

    const before = await readStations(tx, branchId);
    const known = await tx.station.findMany({ where: { id: { in: ids } } });
    const removedIds = before
      .map((station) => station.id)
      .filter((id) => !ids.includes(id));

    assertOwnIds(known, branchId);
    await assertNoDishes(tx, removedIds);
    await assertPrintersExist(tx, branchId, body);

    for (const { id, ...data } of body.stations) {
      await tx.station.upsert({
        where: { id },
        create: { id, ...data, branchId },
        update: { ...data, deletedAt: null },
      });
    }

    await tx.station.updateMany({
      where: { id: { in: removedIds } },
      data: { deletedAt: new Date(), printerId: null, backupPrinterId: null },
    });

    const after = await readStations(tx, branchId);

    await writeAuditLog(tx, {
      branchId,
      entity: 'station',
      entityId: branchId,
      action: 'stations.save',
      userId: actor.staffId,
      before,
      after,
    });
    await saveAndEmitEvent(tx, {
      branchId,
      type: 'printer.changed',
      entity: 'station',
      entityId: branchId,
      payload: { kind: 'station', ids: [...ids, ...removedIds] },
      userId: actor.staffId,
    });

    return { version: body.version + 1, stations: after };
  });
}
