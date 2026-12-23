import type {
  IBranch,
  IBusiness,
  IBusinessChangedPayload,
  IStaffContext,
  ITaxRate,
  TSaveBranchBody,
  TSaveBusinessBody,
  TSaveTaxRatesBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { runInTransaction, type TTx } from '../../lib/transaction';

const branchSelect = {
  id: true,
  name: true,
  code: true,
  address: true,
  city: true,
  state: true,
  pinCode: true,
  phone: true,
  email: true,
  fssaiNo: true,
  upiId: true,
} as const;

function notFound(): AppError {
  return new AppError(404, 'request.not_found', 'We could not find that.');
}

async function readBranch(db: TDb | TTx, branchId: string): Promise<IBranch> {
  const branch = await db.branch.findFirst({
    where: { id: branchId, deletedAt: null },
    select: branchSelect,
  });

  if (!branch) throw notFound();

  return branch;
}

async function readBusiness(
  db: TDb | TTx,
  branchId: string,
): Promise<IBusiness> {
  const branch = await readBranch(db, branchId);
  const row = await db.business.findFirst({
    where: { deletedAt: null, branches: { some: { id: branchId } } },
    select: {
      id: true,
      name: true,
      nameOnBills: true,
      gstin: true,
      logo: true,
    },
  });

  if (!row) throw notFound();

  return { ...row, branch };
}

/** The business itself, without its branch, for the audit row. */
function businessFields(business: IBusiness) {
  const { id, name, nameOnBills, gstin, logo } = business;

  return { id, name, nameOnBills, gstin, logo };
}

async function announce(
  tx: TTx,
  actor: IStaffContext,
  entityId: string,
  payload: IBusinessChangedPayload,
) {
  await saveAndEmitEvent(tx, {
    branchId: actor.branchId,
    type: 'business.changed',
    entity: payload.kind,
    entityId,
    payload,
    userId: actor.staffId,
  });
}

/** The business and the branch of the person who asked. */
export async function getBusiness(
  db: TDb,
  branchId: string,
): Promise<IBusiness> {
  return readBusiness(db, branchId);
}

/** Saves what prints at the top of every bill and GST report. */
export async function saveBusiness(
  db: TDb,
  actor: IStaffContext,
  body: TSaveBusinessBody,
): Promise<IBusiness> {
  return runInTransaction(db, async (tx) => {
    const before = await readBusiness(tx, actor.branchId);

    await tx.business.update({
      where: { id: before.id },
      data: {
        name: body.name,
        nameOnBills: body.nameOnBills,
        gstin: body.gstin,
      },
    });

    const after = await readBusiness(tx, actor.branchId);
    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'business',
      entityId: after.id,
      action: 'business.save',
      userId: actor.staffId,
      before: businessFields(before),
      after: businessFields(after),
    });
    await announce(tx, actor, after.id, { kind: 'business' });

    return after;
  });
}

/** Saves the details of the person's own branch. Another branch answers 404, as if it did not exist. */
export async function saveBranch(
  db: TDb,
  actor: IStaffContext,
  branchId: string,
  body: TSaveBranchBody,
): Promise<IBranch> {
  if (branchId !== actor.branchId) throw notFound();

  return runInTransaction(db, async (tx) => {
    const before = await readBranch(tx, branchId);

    await tx.branch.update({ where: { id: branchId }, data: body });

    const after = await readBranch(tx, branchId);

    await writeAuditLog(tx, {
      branchId,
      entity: 'branch',
      entityId: branchId,
      action: 'branch.save',
      userId: actor.staffId,
      before,
      after,
    });
    await announce(tx, actor, branchId, { kind: 'branch' });

    return after;
  });
}

const rateSelect = { id: true, name: true, rateBp: true } as const;

async function readTaxRates(db: TDb | TTx): Promise<ITaxRate[]> {
  return db.taxRate.findMany({
    where: { deletedAt: null },
    select: rateSelect,
    orderBy: { id: 'asc' },
  });
}

export async function listTaxRates(db: TDb): Promise<ITaxRate[]> {
  return readTaxRates(db);
}

/**
 * Saves the whole list of GST rates. A rate that is not in the list is removed (kept in the
 * database as deleted, so a bill that used it still reads right). Rates are shared by the whole
 * business. A rate that dishes still use cannot be removed (409 tax_rate.in_use).
 */
export async function saveTaxRates(
  db: TDb,
  actor: IStaffContext,
  body: TSaveTaxRatesBody,
): Promise<ITaxRate[]> {
  return runInTransaction(db, async (tx) => {
    const before = await readTaxRates(tx);
    const keptIds = body.rates.map((rate) => rate.id);
    const inUse = await tx.menuItem.count({
      where: { deletedAt: null, taxRateId: { notIn: keptIds } },
    });

    if (inUse > 0) {
      throw new AppError(
        409,
        'tax_rate.in_use',
        'Dishes still use this GST rate. Change their rate first.',
        { items: inUse },
      );
    }

    await tx.taxRate.updateMany({
      where: { deletedAt: null, id: { notIn: keptIds } },
      data: { deletedAt: new Date() },
    });

    for (const rate of body.rates) {
      await tx.taxRate.upsert({
        where: { id: rate.id },
        create: { id: rate.id, name: rate.name, rateBp: rate.rateBp },
        update: { name: rate.name, rateBp: rate.rateBp, deletedAt: null },
      });
    }

    const after = await readTaxRates(tx);
    const business = await readBusiness(tx, actor.branchId);

    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'tax_rates',
      entityId: business.id,
      action: 'tax_rates.save',
      userId: actor.staffId,
      before,
      after,
    });
    await announce(tx, actor, business.id, { kind: 'tax_rates' });

    return after;
  });
}
