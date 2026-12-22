import type { TPermission } from '@savora/shared';

import type { TDb } from '../../src/lib/db';
import { hashSecret } from '../../src/lib/passwords';

let counter = 0;

function nextNumber(): number {
  counter += 1;

  return counter;
}

export async function createBranch(db: TDb): Promise<string> {
  const business = await db.business.create({ data: { name: 'Test Hotel' } });
  const branch = await db.branch.create({
    data: {
      businessId: business.id,
      name: 'Main',
      code: `B${nextNumber()}`,
    },
  });

  return branch.id;
}

interface ICreateStaffOptions {
  branchId: string;
  permissions?: TPermission[];
  pin?: string | null;
  status?: 'active' | 'inactive';
  account?: { username: string; password: string; isActive?: boolean };
}

/** A staff member with their own role, a PIN and, if asked, a password login. */
export async function createStaff(db: TDb, options: ICreateStaffOptions) {
  const number = nextNumber();
  const role = await db.role.create({
    data: {
      name: `Role ${number}`,
      permissions: {
        create: (options.permissions ?? []).map((permission) => ({
          permission,
        })),
      },
    },
  });
  const pin = options.pin === undefined ? '1234' : options.pin;
  const staff = await db.staff.create({
    data: {
      branchId: options.branchId,
      roleId: role.id,
      name: `Staff ${number}`,
      staffCode: `S${number}`,
      status: options.status ?? 'active',
      pinHash: pin ? await hashSecret(pin) : null,
    },
  });

  if (options.account) {
    await db.userAccount.create({
      data: {
        staffId: staff.id,
        username: options.account.username,
        passwordHash: await hashSecret(options.account.password),
        isActive: options.account.isActive ?? true,
      },
    });
  }

  return staff;
}
