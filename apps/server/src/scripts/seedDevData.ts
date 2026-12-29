import {
  DEFAULT_DISCOUNT_LIMITS,
  PERMISSIONS,
  type TPermission,
} from '@savora/shared';
import {
  sampleAreas,
  sampleCustomers,
  sampleTables,
} from '@savora/shared/fixtures';

import type { TDb } from '../lib/db';
import { hashDeviceSecret } from '../lib/deviceSecret';
import { hashSecret, verifySecret } from '../lib/passwords';
import { runInTransaction, type TTx } from '../lib/transaction';

/**
 * SAMPLE DATA FOR TRYING THE APP BY HAND. Not for a real restaurant.
 * The ids and logins are fixed, so the guides in docs/features/ can name them.
 * Running it again puts these people back as they were (PINs reset, locks cleared).
 */
export const SAMPLE = {
  businessId: '00000000-0000-4000-8000-000000000001',
  branchId: '00000000-0000-4000-8000-000000000002',
  // The request file of the printing guide makes printers with these, so seeding still works after
  printerIds: [
    '00000000-0000-4000-8000-000000000501',
    '00000000-0000-4000-8000-000000000502',
  ],
  owner: {
    staffId: '00000000-0000-4000-8000-000000000101',
    roleId: '00000000-0000-4000-8000-000000000201',
    username: 'owner',
    password: 'owner-password-1',
    pin: '1111',
  },
  // So a dish can be saved by hand: the menu needs a kitchen station and a GST rate
  station: { id: '00000000-0000-4000-8000-000000000301', name: 'Main kitchen' },
  taxRate: {
    id: '00000000-0000-4000-8000-000000000401',
    name: 'GST 5%',
    rateBp: 500,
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
  // An approved counter, so the sample people can sign in and the live listener can connect.
  // Its secret is public on purpose: this is sample data, never a real restaurant.
  device: {
    id: '00000000-0000-4000-8000-000000000301',
    name: 'Sample counter',
    secret: 'sample-counter-secret-for-trying-things-out-only',
  },
} as const;

const CASHIER_PERMISSIONS: TPermission[] = [
  'bill.create',
  'bill.edit',
  'bill.discount',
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
  db: TTx,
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
  db: TTx,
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

/** Thrown when the database holds something that is not sample data. */
export class SeedRefusedError extends Error {
  constructor(found: string) {
    super(
      `This database already holds real data (${found}), so the sample data was not added. ` +
        'The sample data sets known passwords and PINs. Use an empty database, for example DATABASE_URL=file:./data/try.db.',
    );
    this.name = 'SeedRefusedError';
  }
}

/**
 * Refuses when the database holds anything that is not the untouched sample:
 * another business, branch, role, person, sign-in account or device, or a
 * sample PIN or password that was changed (soft-deleted rows count too). Only an
 * empty database, or one that holds just the sample data as seeded, may be
 * seeded. Add a check here whenever a module adds a table with real data.
 */
async function assertOnlySampleData(db: TTx): Promise<void> {
  const notSample = (ids: string[]) => ({ id: { notIn: ids } });
  const found: string[] = [];

  const checks = [
    [
      'business',
      await db.business.count({ where: notSample([SAMPLE.businessId]) }),
    ],
    ['branch', await db.branch.count({ where: notSample([SAMPLE.branchId]) })],
    [
      'role',
      await db.role.count({
        where: notSample([
          SAMPLE.owner.roleId,
          SAMPLE.cashier.roleId,
          SAMPLE.cook.roleId,
        ]),
      }),
    ],
    [
      'staff',
      await db.staff.count({
        where: notSample([
          SAMPLE.owner.staffId,
          SAMPLE.cashier.staffId,
          SAMPLE.cook.staffId,
        ]),
      }),
    ],
    [
      'sign-in account',
      await db.userAccount.count({
        where: {
          NOT: {
            staffId: SAMPLE.owner.staffId,
            username: SAMPLE.owner.username,
          },
        },
      }),
    ],
    [
      'device',
      await db.device.count({ where: { id: { not: SAMPLE.device.id } } }),
    ],
    [
      'station',
      await db.station.count({ where: notSample([SAMPLE.station.id]) }),
    ],
    [
      'printer',
      await db.printer.count({ where: notSample([...SAMPLE.printerIds]) }),
    ],
    [
      'dining area',
      await db.diningArea.count({
        where: notSample(sampleAreas.map((area) => area.id)),
      }),
    ],
    [
      'table',
      await db.diningTable.count({
        where: notSample(sampleTables.map((table) => table.id)),
      }),
    ],
  ] as const;

  for (const [name, count] of checks) {
    if (count > 0) found.push(`${count} ${name}`);
  }

  found.push(...(await changedSampleLogins(db)));
  found.push(...(await removedSampleRows(db)));

  if (found.length > 0) throw new SeedRefusedError(found.join(', '));
}

/**
 * A sample person or role that was removed or switched off means the restaurant is in real use.
 * Seeding would bring the known sample login back.
 */
async function removedSampleRows(db: TTx): Promise<string[]> {
  const people = [SAMPLE.owner, SAMPLE.cashier, SAMPLE.cook];
  const removed: string[] = [];

  const staff = await db.staff.count({
    where: {
      id: { in: people.map((person) => person.staffId) },
      OR: [{ deletedAt: { not: null } }, { status: { not: 'active' } }],
    },
  });
  const roles = await db.role.count({
    where: {
      id: { in: people.map((person) => person.roleId) },
      deletedAt: { not: null },
    },
  });

  if (staff > 0)
    removed.push('a sample person who was removed or switched off');
  if (roles > 0) removed.push('a sample role that was removed');

  return removed;
}

/**
 * A sample person whose PIN, or the owner whose password, is no longer the
 * sample one has been taken into real use. Seeding again would put the known
 * sample login back, so that counts as real data too.
 */
async function changedSampleLogins(db: TTx): Promise<string[]> {
  const changed: string[] = [];
  const people = [SAMPLE.owner, SAMPLE.cashier, SAMPLE.cook];

  for (const person of people) {
    const staff = await db.staff.findUnique({ where: { id: person.staffId } });

    if (staff && !(await verifySecret(person.pin, staff.pinHash ?? ''))) {
      changed.push('a sample PIN that was changed');
    }
  }

  const account = await db.userAccount.findUnique({
    where: { staffId: SAMPLE.owner.staffId },
  });

  if (
    account &&
    !(await verifySecret(SAMPLE.owner.password, account.passwordHash))
  ) {
    changed.push('a sample password that was changed');
  }

  return changed;
}

/**
 * Adds the sample restaurant, an owner, a cashier and a cook. Safe to run again.
 * Throws SeedRefusedError if the database holds anything that is not sample data.
 */
export async function seedDevData(client: TDb): Promise<void> {
  // One transaction, so nothing can be added between the check and the writes
  await runInTransaction(client, async (db) => {
    await assertOnlySampleData(db);
    await writeSampleData(db);
  });
}

async function writeSampleData(db: TTx): Promise<void> {
  await db.business.upsert({
    where: { id: SAMPLE.businessId },
    // The sample restaurant is already set up, so no setup code is asked for
    create: {
      id: SAMPLE.businessId,
      name: 'Sample Hotel',
      setupDoneAt: new Date(),
    },
    update: { name: 'Sample Hotel', deletedAt: null, setupDoneAt: new Date() },
  });
  await db.branch.upsert({
    where: { id: SAMPLE.branchId },
    create: {
      id: SAMPLE.branchId,
      businessId: SAMPLE.businessId,
      name: 'Main branch',
      code: 'MAIN',
      isMain: true,
      // Made up. A branch needs one before it can make a bill
      fssaiNo: '11223344556677',
    },
    update: {
      name: 'Main branch',
      fssaiNo: '11223344556677',
      deletedAt: null,
    },
  });

  await db.station.upsert({
    where: { id: SAMPLE.station.id },
    create: { ...SAMPLE.station, branchId: SAMPLE.branchId },
    update: { name: SAMPLE.station.name, deletedAt: null },
  });
  await db.taxRate.upsert({
    where: { id: SAMPLE.taxRate.id },
    create: SAMPLE.taxRate,
    update: {
      name: SAMPLE.taxRate.name,
      rateBp: SAMPLE.taxRate.rateBp,
      deletedAt: null,
    },
  });

  // The areas and tables of the sample restaurant's floor. A table keeps its status over a second seed
  for (const area of sampleAreas) {
    const data = { ...area, branchId: SAMPLE.branchId, deletedAt: null };

    await db.diningArea.upsert({
      where: { id: area.id },
      create: data,
      update: data,
    });
  }
  // By phone, so a customer already made by trying a delivery is left as they are
  for (const { id, phone, name } of sampleCustomers) {
    await db.customer.upsert({
      where: { phone },
      create: { id, phone, name, phoneLast4: phone.slice(-4) },
      update: {},
    });
  }
  for (const { status, currentOrderId, ...table } of sampleTables) {
    const data = { ...table, branchId: SAMPLE.branchId, deletedAt: null };

    await db.diningTable.upsert({
      where: { id: table.id },
      create: { ...data, status, currentOrderId },
      update: data,
    });
  }

  await saveRole(db, SAMPLE.owner.roleId, 'Owner', PERMISSIONS);
  await saveRole(db, SAMPLE.cashier.roleId, 'Cashier', CASHIER_PERMISSIONS);
  await saveRole(db, SAMPLE.cook.roleId, 'Cook', COOK_PERMISSIONS);

  // Kept if the owner changed it, like a table's status
  const limits = JSON.stringify({
    [SAMPLE.owner.roleId]: DEFAULT_DISCOUNT_LIMITS.owner,
    [SAMPLE.cashier.roleId]: DEFAULT_DISCOUNT_LIMITS.cashier,
  });
  const saved = await db.setting.findFirst({
    where: { branchId: SAMPLE.branchId, key: 'discount.limits' },
  });

  if (!saved) {
    await db.setting.create({
      data: {
        branchId: SAMPLE.branchId,
        key: 'discount.limits',
        value: limits,
      },
    });
  }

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

  // Put the sample counter back as an approved device, even if it was blocked or its PIN pad locked
  const sampleDevice = {
    branchId: SAMPLE.branchId,
    name: SAMPLE.device.name,
    platform: 'web',
    kind: 'counter',
    startsInFocus: false,
    tokenHash: hashDeviceSecret(SAMPLE.device.secret),
    status: 'approved' as const,
    failedPinCount: 0,
    pinTriesSince: null,
    pinLockedUntil: null,
    deletedAt: null,
  };

  await db.device.upsert({
    where: { id: SAMPLE.device.id },
    create: { id: SAMPLE.device.id, ...sampleDevice },
    update: sampleDevice,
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
