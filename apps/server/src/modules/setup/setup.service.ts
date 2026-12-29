import {
  DEFAULT_NUMBERING,
  DEFAULT_DISCOUNT_LIMITS,
  DEFAULT_ROLES,
  DEFAULT_TAX_SETUP,
  newId,
  numberingSettingSchema,
  taxSetupSchema,
  type ISetupFinishResponse,
  type ISetupStatus,
  type TFinishSetupBody,
  type TPeopleStepBody,
  type TRestaurantStepBody,
  type TTaxStepBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { safeJson } from '../../lib/safeJson';
import { ensureMainStation } from '../../lib/stations';
import { ensureTaxRate } from '../../lib/taxRates';
import { hashSecret } from '../../lib/passwords';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { createOwnerDevice } from '../devices/devices.service';
import { addSampleMenu } from '../menu/menuSample.service';

const OWNER_ROLE_NAME = 'Owner';
/** The menu can also come later, from Excel or typed in, so it is not on this list. */
const REQUIRED_STEPS = ['restaurant', 'tax', 'people'] as const;

function setupDone(): AppError {
  return new AppError(
    409,
    'setup.done',
    'Setup is finished. Sign in to change settings.',
  );
}

function restaurantFirst(): AppError {
  return new AppError(
    409,
    'setup.restaurant_first',
    'Fill in your restaurant first.',
  );
}

async function findBusiness(db: TDb | TTx) {
  return db.business.findFirst({
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      setupDoneAt: true,
      branches: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'asc' },
        take: 1,
        select: { id: true, code: true },
      },
    },
  });
}

/** True once first-run setup has been finished. The setup routes answer 409 from then on. */
export async function isSetupDone(db: TDb | TTx): Promise<boolean> {
  const business = await findBusiness(db);

  return Boolean(business?.setupDoneAt);
}

/** Throws 409 `setup.done` once setup is finished. */
export async function assertSetupOpen(db: TDb | TTx): Promise<void> {
  if (await isSetupDone(db)) throw setupDone();
}

/** Which steps are saved. Open to everyone: it tells the app whether to show the setup screens. */
export async function getSetupStatus(db: TDb | TTx): Promise<ISetupStatus> {
  const business = await findBusiness(db);
  const branch = business?.branches[0];
  const steps = { restaurant: false, tax: false, people: false, menu: false };

  if (business && branch) {
    steps.restaurant = true;
    steps.tax =
      (await db.setting.count({
        where: { branchId: branch.id, key: 'tax.setup', deletedAt: null },
      })) > 0;
    steps.people =
      (await db.staff.count({
        where: {
          branchId: branch.id,
          deletedAt: null,
          role: { name: OWNER_ROLE_NAME, deletedAt: null },
          account: { isNot: null },
        },
      })) > 0;
    steps.menu = (await db.menuItem.count({ where: { deletedAt: null } })) > 0;
  }

  return { done: Boolean(business?.setupDoneAt), steps };
}

/** Inside the save, so two saves that run together cannot both pass a stale check. */
async function openBusiness(tx: TTx) {
  const business = await findBusiness(tx);

  if (business?.setupDoneAt) throw setupDone();

  return business;
}

async function requireBranch(tx: TTx): Promise<{ id: string; code: string }> {
  const branch = (await openBusiness(tx))?.branches[0];

  if (!branch) throw restaurantFirst();

  return branch;
}

/** Writes one setting row of a branch, adding 1 to its version when it exists. */
async function writeSetting(
  tx: TTx,
  branchId: string,
  key: string,
  value: unknown,
): Promise<void> {
  const json = JSON.stringify(value);
  const existing = await tx.setting.findUnique({
    where: { branchId_key: { branchId, key } },
    select: { id: true },
  });

  if (existing) {
    await tx.setting.update({
      where: { id: existing.id },
      data: { value: json, deletedAt: null, version: { increment: 1 } },
    });
  } else {
    await tx.setting.create({ data: { branchId, key, value: json } });
  }
}

/**
 * Bill numbers start with the branch code (decision 34). Written when no numbering is saved yet,
 * or when the saved prefix is still the one an earlier save of this step wrote, so a person who
 * chose their own prefix is never overwritten.
 */
async function writeNumberingPrefix(
  tx: TTx,
  branchId: string,
  previousCode: string | null,
  code: string,
): Promise<void> {
  const row = await tx.setting.findUnique({
    where: { branchId_key: { branchId, key: 'numbering' } },
    select: { value: true },
  });
  const saved = row
    ? numberingSettingSchema.safeParse(safeJson(row.value))
    : null;
  const previousPrefix = previousCode?.slice(0, 4);

  if (saved && (!saved.success || saved.data.bill.prefix !== previousPrefix)) {
    return;
  }

  const base = saved?.success ? saved.data : DEFAULT_NUMBERING;

  await writeSetting(tx, branchId, 'numbering', {
    ...base,
    bill: { ...base.bill, prefix: code.slice(0, 4) },
  });
}

/** Step 1: the business and its main branch. Saving again changes them. */
export async function saveRestaurantStep(
  db: TDb,
  body: TRestaurantStepBody,
): Promise<ISetupStatus> {
  return runInTransaction(db, async (tx) => {
    const found = await openBusiness(tx);
    const businessData = {
      name: body.business.name,
      nameOnBills: body.business.nameOnBills,
      gstin: body.business.gstin,
    };
    const branchData = { ...body.branch, code: body.branchCode };

    const business = found
      ? await tx.business.update({
          where: { id: found.id },
          data: businessData,
        })
      : await tx.business.create({ data: businessData });
    const existing = found?.branches[0];
    const branch = existing
      ? await tx.branch.update({ where: { id: existing.id }, data: branchData })
      : await tx.branch.create({
          data: { ...branchData, businessId: business.id, isMain: true },
        });

    await ensureMainStation(tx, branch.id);
    await writeNumberingPrefix(
      tx,
      branch.id,
      existing?.code ?? null,
      body.branchCode,
    );
    await writeAuditLog(tx, {
      branchId: branch.id,
      entity: 'business',
      entityId: business.id,
      action: 'setup.restaurant',
      after: { name: business.name, branchCode: body.branchCode },
    });

    return getSetupStatus(tx);
  });
}

/**
 * The GST scheme can be changed while setup is open, after the sample menu went in. Its dishes
 * then move between 5% and 0%, so a registered shop never bills them without GST.
 */
async function moveMenuToScheme(tx: TTx, registered: boolean): Promise<void> {
  const where = {
    deletedAt: null,
    taxRate: { rateBp: registered ? 0 : 500 },
  };

  if ((await tx.menuItem.count({ where })) === 0) return;

  const taxRateId = await ensureTaxRate(tx, registered ? 500 : 0);

  await tx.menuItem.updateMany({ where, data: { taxRateId } });
}

/** Step 2: the GST scheme and prices, with a first GST rate when there is none. */
export async function saveTaxStep(
  db: TDb,
  body: TTaxStepBody,
): Promise<ISetupStatus> {
  return runInTransaction(db, async (tx) => {
    const branch = await requireBranch(tx);
    const before = await tx.setting.findFirst({
      where: { branchId: branch.id, key: 'tax.setup', deletedAt: null },
      select: { value: true },
    });
    // Nothing saved yet counts as registered, which is what the sample menu takes it for
    const was =
      taxSetupSchema.safeParse(safeJson(before?.value)).data ??
      DEFAULT_TAX_SETUP;

    await writeSetting(tx, branch.id, 'tax.setup', {
      ...DEFAULT_TAX_SETUP,
      ...body.tax,
    });

    // The menu points each dish at a rate, so there is always at least one (decision 50)
    const rates = await tx.taxRate.findMany({
      where: { deletedAt: null },
      select: { rateBp: true },
    });
    const registered = body.tax.gstScheme === 'regular';

    if (rates.length === 0) {
      await tx.taxRate.create({
        data: registered
          ? { name: 'GST 5%', rateBp: 500 }
          : { name: 'No GST', rateBp: 0 },
      });
    } else if (registered && rates.every((rate) => rate.rateBp === 0)) {
      await tx.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } });
    }

    if (registered !== (was.gstScheme === 'regular')) {
      await moveMenuToScheme(tx, registered);
    }

    await writeAuditLog(tx, {
      branchId: branch.id,
      entity: 'setting',
      entityId: branch.id,
      action: 'setup.tax',
      after: body.tax,
    });

    return getSetupStatus(tx);
  });
}

/** Makes the default roles that do not exist yet. A role that exists keeps its permissions. */
async function ensureDefaultRoles(tx: TTx): Promise<Map<string, string>> {
  const roleIds = new Map<string, string>();

  for (const role of DEFAULT_ROLES) {
    const existing = await tx.role.findUnique({
      where: { name: role.name },
      select: { id: true },
    });

    if (existing) {
      await tx.role.update({
        where: { id: existing.id },
        data: { deletedAt: null },
      });
      roleIds.set(role.key, existing.id);
      continue;
    }

    const created = await tx.role.create({ data: { name: role.name } });

    await tx.rolePermission.createMany({
      data: role.permissions.map((permission) => ({
        roleId: created.id,
        permission,
      })),
    });
    roleIds.set(role.key, created.id);
  }

  return roleIds;
}

/** Step 3: the default roles, the owner with a password, and the staff with PINs. */
export async function savePeopleStep(
  db: TDb,
  body: TPeopleStepBody,
): Promise<ISetupStatus> {
  // Slow hashes are made before the transaction, so it stays short
  const ownerPin = await hashSecret(body.owner.pin);
  const ownerPassword = await hashSecret(body.owner.password);
  const staffPins = await Promise.all(
    body.staff.map((person) => hashSecret(person.pin)),
  );

  return runInTransaction(db, async (tx) => {
    const branch = await requireBranch(tx);
    const roleIds = await ensureDefaultRoles(tx);

    if (body.serviceStyle) {
      await writeSetting(tx, branch.id, 'service.style', body.serviceStyle);
    }

    const ownerRoleId = roleIds.get('owner')!;

    // Without a saved limit nobody may give any discount
    await writeSetting(
      tx,
      branch.id,
      'discount.limits',
      Object.fromEntries(
        Object.entries(DEFAULT_DISCOUNT_LIMITS).map(([key, limit]) => [
          roleIds.get(key)!,
          limit,
        ]),
      ),
    );
    let counter = await tx.staff.count({ where: { branchId: branch.id } });
    const nextStaffCode = () => `S${String(++counter).padStart(3, '0')}`;

    const owner = await tx.staff.findFirst({
      where: { branchId: branch.id, roleId: ownerRoleId, deletedAt: null },
      select: { id: true, account: { select: { id: true } } },
    });
    const taken = await tx.userAccount.findUnique({
      where: { username: body.owner.username },
      select: { staffId: true },
    });

    if (taken && taken.staffId !== owner?.id) {
      throw new AppError(
        409,
        'request.conflict',
        'Someone else changed this. Please check and try again.',
      );
    }

    const ownerData = {
      name: body.owner.name,
      phone: body.owner.phone,
      pinHash: ownerPin,
      failedPinCount: 0,
      pinLockedUntil: null,
    };
    const ownerId = owner
      ? (await tx.staff.update({ where: { id: owner.id }, data: ownerData })).id
      : (
          await tx.staff.create({
            data: {
              ...ownerData,
              branchId: branch.id,
              roleId: ownerRoleId,
              staffCode: nextStaffCode(),
            },
          })
        ).id;
    const accountData = {
      username: body.owner.username,
      passwordHash: ownerPassword,
      isActive: true,
      deletedAt: null,
    };

    if (owner?.account) {
      await tx.userAccount.update({
        where: { id: owner.account.id },
        data: accountData,
      });
    } else {
      await tx.userAccount.create({
        data: { ...accountData, staffId: ownerId },
      });
    }

    // The list on the screen is the whole list. A person who is still on it (same name, same
    // role) stays the same person with the same id, so nothing that points at them breaks. The
    // others are removed, and new people are added.
    const existing = await tx.staff.findMany({
      where: { branchId: branch.id, deletedAt: null, id: { not: ownerId } },
      select: { id: true, name: true, roleId: true },
    });
    const kept = new Set<string>();

    for (const [index, person] of body.staff.entries()) {
      const roleId = roleIds.get(person.roleKey)!;
      const same = existing.find(
        (row) =>
          !kept.has(row.id) &&
          row.name === person.name &&
          row.roleId === roleId,
      );

      if (same) {
        kept.add(same.id);
        await tx.staff.update({
          where: { id: same.id },
          data: {
            pinHash: staffPins[index],
            failedPinCount: 0,
            pinLockedUntil: null,
          },
        });
        continue;
      }

      await tx.staff.create({
        data: {
          id: newId(),
          branchId: branch.id,
          roleId,
          name: person.name,
          staffCode: nextStaffCode(),
          pinHash: staffPins[index],
        },
      });
    }

    await tx.staff.updateMany({
      where: {
        id: {
          in: existing.filter((row) => !kept.has(row.id)).map((row) => row.id),
        },
      },
      data: { deletedAt: new Date() },
    });

    await writeAuditLog(tx, {
      branchId: branch.id,
      entity: 'staff',
      entityId: ownerId,
      action: 'setup.people',
      after: {
        ownerStaffId: ownerId,
        staffCount: body.staff.length,
        serviceStyle: body.serviceStyle,
      },
    });

    return getSetupStatus(tx);
  });
}

/** Step 5: the sample menu. Saving it again, or over a menu that has dishes, changes nothing. */
export async function saveMenuStep(db: TDb): Promise<ISetupStatus> {
  return runInTransaction(db, async (tx) => {
    const branch = await requireBranch(tx);

    await addSampleMenu(tx, { branchId: branch.id });

    return getSetupStatus(tx);
  });
}

/**
 * Closes setup for good, once the restaurant, the tax and the owner are saved. A device sent with
 * it is paired in the same save, so setup never closes with that device half made.
 */
export async function finishSetup(
  db: TDb,
  body: TFinishSetupBody = {},
): Promise<ISetupFinishResponse> {
  return runInTransaction(db, async (tx) => {
    const business = await openBusiness(tx);
    const status = await getSetupStatus(tx);
    const missing = REQUIRED_STEPS.filter((step) => !status.steps[step]);

    if (!business || !business.branches[0] || missing.length > 0) {
      throw new AppError(
        409,
        'setup.not_ready',
        'Setup is not complete yet. Finish the steps that are still open.',
        { missing },
      );
    }

    await tx.business.update({
      where: { id: business.id },
      data: { setupDoneAt: new Date() },
    });
    await writeAuditLog(tx, {
      branchId: business.branches[0].id,
      entity: 'business',
      entityId: business.id,
      action: 'setup.finish',
    });

    const done = await getSetupStatus(tx);

    if (!body.device) return done;

    const branchId = business.branches[0].id;
    // The people step is required above, so there is an owner
    const owner = await tx.staff.findFirstOrThrow({
      where: {
        branchId,
        deletedAt: null,
        role: { name: OWNER_ROLE_NAME },
        account: { isNot: null },
      },
      select: { id: true },
    });
    const deviceToken = await createOwnerDevice(tx, {
      ...body.device,
      branchId,
      ownerStaffId: owner.id,
    });

    return { ...done, deviceToken };
  });
}
