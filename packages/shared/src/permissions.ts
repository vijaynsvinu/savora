import { z } from 'zod';

/**
 * Every action a role can be given. Written as `area.action`.
 * The server checks these with `requirePermission`, and the apps use the same keys to hide what the server would refuse.
 */
export const PERMISSIONS = [
  'bill.create',
  'bill.edit',
  'bill.cancel',
  'bill.discount',
  'bill.reprint',
  'payment.take',
  'payment.refund',
  'table.manage',
  'kot.view',
  'kot.update',
  'menu.view',
  'menu.manage',
  'dish.availability',
  'inventory.view',
  'inventory.manage',
  'staff.view',
  'staff.manage',
  'attendance.manage',
  'payroll.manage',
  'expense.add',
  'expense.manage',
  'report.view',
  'customer.manage',
  'settings.manage',
  'device.manage',
  'role.manage',
  // Work on every branch, not only the one the person belongs to. The owner has it.
  'branch.all',
] as const;

export type TPermission = (typeof PERMISSIONS)[number];

export const permissionSchema = z.enum(PERMISSIONS);

export function isPermission(value: string): value is TPermission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
