import type { TClientKind, TPermission } from '@savora/shared';

import type { TDb } from '../../src/lib/db';
import type { IRequestDevice } from '../../src/lib/deviceAuth';
import { hashDeviceSecret, newDeviceSecret } from '../../src/lib/deviceSecret';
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

interface ICreateDeviceOptions {
  status?: 'pending' | 'approved' | 'blocked';
  kind?: TClientKind;
  name?: string;
}

/** A paired device. `secret` is what it sends in X-Device-Token; `request` is what the server reads from it. */
export async function createDevice(
  db: TDb,
  branchId: string,
  options: ICreateDeviceOptions = {},
) {
  const secret = newDeviceSecret();
  const row = await db.device.create({
    data: {
      branchId,
      name: options.name ?? `Device ${nextNumber()}`,
      platform: 'web',
      kind: options.kind ?? 'counter',
      status: options.status ?? 'approved',
      tokenHash: hashDeviceSecret(secret),
    },
  });
  const request: IRequestDevice = {
    id: row.id,
    branchId,
    name: row.name,
    kind: options.kind ?? 'counter',
    status: row.status,
  };

  return { id: row.id, secret, request };
}
