import { PERMISSIONS, type TPermission } from '@savora/shared';

import type { TDb } from '../lib/db';
import { hashSecret } from '../lib/passwords';

/**
 * SAMPLE DATA FOR TRYING THE APP BY HAND. Not for a real restaurant.
 * The ids and logins are fixed, so the guides in docs/features/ can name them.
 * Running it again puts these people back as they were (PINs reset, locks cleared).
 */
export const SAMPLE = {
  businessId: '00000000-0000-4000-8000-000000000001',
  branchId: '00000000-0000-4000-8000-000000000002',
  owner: {
    staffId: '00000000-0000-4000-8000-000000000101',
    roleId: '00000000-0000-4000-8000-000000000201',
    username: 'owner',
    password: 'owner-password-1',
    pin: '1111',
  },
  cashier: {
    staffId: '00000000-0000-4000-8000-000000000102',
    roleId: '00000000-0000-4000-8000-000000000202',
    pin: '1234',
  },
  cook: {
    staffId: '00000000-0000-4000-8000-000000000103',
    roleId: '00000000-0000-4000-8000-000000000203',
    pin: '5678',
  },
} as const;

const CASHIER_PERMISSIONS: TPermission[] = [
  'bill.create',
  'bill.edit',
  'bill.reprint',
  'payment.take',
  'table.manage',
  'menu.view',
  'customer.manage',
  'expense.add',
];

const COOK_PERMISSIONS: TPermission[] = [
  'kot.view',
  'kot.update',
  'dish.availability',
];

async function saveRole(
  db: TDb,
  id: string,
  name: string,
  permissions: readonly TPermission[],
): Promise<void> {
  await db.role.upsert({
    where: { id },
    create: { id, name },
    update: { name, deletedAt: null },
  });

  // Put the permissions back exactly as listed
  await db.rolePermission.deleteMany({ where: { roleId: id } });
  await db.rolePermission.createMany({
    data: permissions.map((permission) => ({ roleId: id, permission })),
  });
}

async function saveStaff(
  db: TDb,
  input: {
    id: string;
    roleId: string;
    name: string;
    staffCode: string;
    pin: string;
  },
): Promise<void> {
  const data = {
    branchId: SAMPLE.branchId,
    roleId: input.roleId,
    name: input.name,
    staffCode: input.staffCode,
    status: 'active' as const,
    pinHash: await hashSecret(input.pin),
    failedPinCount: 0,
    pinLockedUntil: null,
    deletedAt: null,
  };

  await db.staff.upsert({
    where: { id: input.id },
    create: { id: input.id, ...data },
    update: data,
  });
}

/** Adds the sample restaurant, an owner, a cashier and a cook. Safe to run again. */
export async function seedDevData(db: TDb): Promise<void> {
  await db.business.upsert({
    where: { id: SAMPLE.businessId },
    create: { id: SAMPLE.businessId, name: 'Sample Hotel' },
    update: { name: 'Sample Hotel', deletedAt: null },
  });
  await db.branch.upsert({
    where: { id: SAMPLE.branchId },
    create: {
      id: SAMPLE.branchId,
      businessId: SAMPLE.businessId,
      name: 'Main branch',
      code: 'MAIN',
      isMain: true,
    },
    update: { name: 'Main branch', deletedAt: null },
  });

  await saveRole(db, SAMPLE.owner.roleId, 'Owner', PERMISSIONS);
  await saveRole(db, SAMPLE.cashier.roleId, 'Cashier', CASHIER_PERMISSIONS);
  await saveRole(db, SAMPLE.cook.roleId, 'Cook', COOK_PERMISSIONS);

  await saveStaff(db, {
    id: SAMPLE.owner.staffId,
    roleId: SAMPLE.owner.roleId,
    name: 'Owner',
    staffCode: 'OWN1',
    pin: SAMPLE.owner.pin,
  });
  await saveStaff(db, {
    id: SAMPLE.cashier.staffId,
    roleId: SAMPLE.cashier.roleId,
    name: 'Asha (cashier)',
    staffCode: 'CASH1',
    pin: SAMPLE.cashier.pin,
  });
  await saveStaff(db, {
    id: SAMPLE.cook.staffId,
    roleId: SAMPLE.cook.roleId,
    name: 'Ravi (cook)',
    staffCode: 'COOK1',
    pin: SAMPLE.cook.pin,
  });

  const passwordHash = await hashSecret(SAMPLE.owner.password);

  await db.userAccount.upsert({
    where: { staffId: SAMPLE.owner.staffId },
    create: {
      staffId: SAMPLE.owner.staffId,
      username: SAMPLE.owner.username,
      passwordHash,
    },
    update: {
      username: SAMPLE.owner.username,
      passwordHash,
      isActive: true,
      deletedAt: null,
    },
  });
}
