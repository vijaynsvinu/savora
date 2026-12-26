import {
  MAX_PRINTERS,
  type IPrinter,
  type IPrinterTestResult,
  type IStaffContext,
  type TSavePrinterBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { assertOwnIds, idReused } from '../../lib/ownIds';
import { runInTransaction, type TTx } from '../../lib/transaction';

const PRINTER_FIELDS = {
  id: true,
  name: true,
  connection: true,
  address: true,
  paperWidth: true,
  role: true,
} as const;

function notFound(): AppError {
  return new AppError(404, 'request.not_found', 'Printer not found.');
}

export async function listPrinters(
  db: TDb | TTx,
  branchId: string,
): Promise<IPrinter[]> {
  const rows = await db.printer.findMany({
    where: { branchId, deletedAt: null },
    orderBy: { id: 'asc' },
    select: PRINTER_FIELDS,
  });

  // The CHECKs in the migration keep these three to the listed values
  return rows as IPrinter[];
}

async function record(
  tx: TTx,
  actor: IStaffContext,
  action: string,
  printerId: string,
  change: { before?: unknown; after?: unknown },
): Promise<void> {
  await writeAuditLog(tx, {
    branchId: actor.branchId,
    entity: 'printer',
    entityId: printerId,
    action,
    userId: actor.staffId,
    ...change,
  });
  await saveAndEmitEvent(tx, {
    branchId: actor.branchId,
    type: 'printer.changed',
    entity: 'printer',
    entityId: printerId,
    payload: { kind: 'printer', ids: [printerId] },
    userId: actor.staffId,
  });
}

/** Sending the same new printer twice answers the same. A removed one that is sent again comes back. */
export async function createPrinter(
  db: TDb,
  actor: IStaffContext,
  body: TSavePrinterBody,
): Promise<IPrinter> {
  const { branchId } = actor;
  const { id, ...data } = body;

  return runInTransaction(db, async (tx) => {
    const known = await tx.printer.findUnique({ where: { id } });

    assertOwnIds(known ? [known] : [], branchId);

    if (known && !known.deletedAt) {
      const isSame = Object.entries(data).every(
        ([key, value]) => known[key as keyof typeof data] === value,
      );

      if (!isSame) throw idReused();

      return body;
    }

    if ((await listPrinters(tx, branchId)).length >= MAX_PRINTERS) {
      throw new AppError(
        400,
        'validation.failed',
        'There are too many printers.',
      );
    }

    await tx.printer.upsert({
      where: { id },
      create: { id, ...data, branchId },
      update: { ...data, deletedAt: null },
    });
    await record(tx, actor, 'printer.create', id, { after: body });

    return body;
  });
}

async function findPrinter(
  tx: TTx | TDb,
  branchId: string,
  printerId: string,
): Promise<IPrinter> {
  const row = await tx.printer.findFirst({
    where: { id: printerId, branchId, deletedAt: null },
    select: PRINTER_FIELDS,
  });

  if (!row) throw notFound();

  return row as IPrinter;
}

export async function updatePrinter(
  db: TDb,
  actor: IStaffContext,
  printerId: string,
  body: TSavePrinterBody,
): Promise<IPrinter> {
  if (body.id !== printerId) throw idReused();

  const { id, ...data } = body;

  return runInTransaction(db, async (tx) => {
    const before = await findPrinter(tx, actor.branchId, id);

    await tx.printer.update({ where: { id }, data });
    await record(tx, actor, 'printer.update', id, { before, after: body });

    return body;
  });
}

/** A printer a station still uses stays, or its tickets would stop printing without anyone knowing. */
export async function removePrinter(
  db: TDb,
  actor: IStaffContext,
  printerId: string,
): Promise<void> {
  await runInTransaction(db, async (tx) => {
    const before = await findPrinter(tx, actor.branchId, printerId);
    const stations = await tx.station.findMany({
      where: {
        branchId: actor.branchId,
        deletedAt: null,
        OR: [{ printerId }, { backupPrinterId: printerId }],
      },
      select: { id: true, name: true },
    });

    if (stations.length > 0) {
      throw new AppError(
        409,
        'printer.in_use',
        'A station still prints on this printer. Change the station first.',
        { stations },
      );
    }

    await tx.printer.update({
      where: { id: printerId },
      data: { deletedAt: new Date() },
    });
    await record(tx, actor, 'printer.delete', printerId, { before });
  });
}

/**
 * A stand-in until the server can print (item 6.1). It connects to nothing and never says that a
 * printer works.
 */
export async function testPrinter(
  db: TDb,
  branchId: string,
  printerId: string,
): Promise<IPrinterTestResult> {
  await findPrinter(db, branchId, printerId);

  return {
    ok: false,
    message: 'Test printing is not built yet. Nothing was sent to the printer.',
  };
}
