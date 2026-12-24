import { PERMISSIONS, type TPermission } from '../permissions';

// The roles first-run setup makes, and what each may do. docs/rules/permissions.md
// shows the same table. The owner can change any role but Owner later
// (Settings, Roles and permissions); these are only the starting values.

export const DEFAULT_ROLE_KEYS = [
  'owner',
  'manager',
  'cashier',
  'captain',
  'cook',
  'helper',
] as const;

export type TDefaultRoleKey = (typeof DEFAULT_ROLE_KEYS)[number];

export interface IDefaultRole {
  key: TDefaultRoleKey;
  name: string;
  /** Owner can't be edited or removed, and always has every permission. */
  locked: boolean;
  /** How this role signs in: a PIN on shared screens, a password where it reaches from the internet. */
  signIn: 'pin_and_password' | 'pin';
  permissions: readonly TPermission[];
}

const everythingExcept = (
  ...left: readonly TPermission[]
): readonly TPermission[] =>
  PERMISSIONS.filter((permission) => !left.includes(permission));

export const DEFAULT_ROLES: readonly IDefaultRole[] = [
  {
    key: 'owner',
    name: 'Owner',
    locked: true,
    signIn: 'pin_and_password',
    permissions: PERMISSIONS,
  },
  {
    key: 'manager',
    name: 'Manager',
    locked: false,
    signIn: 'pin_and_password',
    // Only the owner changes what a role may do and works across every branch
    permissions: everythingExcept('role.manage', 'branch.all'),
  },
  {
    key: 'cashier',
    name: 'Cashier',
    locked: false,
    signIn: 'pin',
    permissions: [
      'bill.create',
      'bill.edit',
      'bill.discount',
      'bill.reprint',
      'payment.take',
      'table.manage',
      'menu.view',
      'dish.availability',
      'customer.manage',
      'expense.add',
    ],
  },
  {
    key: 'captain',
    name: 'Captain',
    locked: false,
    signIn: 'pin',
    permissions: [
      'bill.create',
      'bill.edit',
      'table.manage',
      'kot.view',
      'menu.view',
      'dish.availability',
    ],
  },
  {
    key: 'cook',
    name: 'Cook',
    locked: false,
    signIn: 'pin',
    permissions: ['kot.view', 'kot.update', 'menu.view', 'dish.availability'],
  },
  {
    key: 'helper',
    name: 'Helper',
    locked: false,
    signIn: 'pin',
    // Attendance only: checking in at the kiosk needs no permission
    permissions: [],
  },
];

export const getDefaultRole = (key: TDefaultRoleKey): IDefaultRole => {
  const role = DEFAULT_ROLES.find((candidate) => candidate.key === key);

  if (!role) throw new Error(`Unknown default role ${key}`);

  return role;
};

/**
 * Actions that a person without the permission can still finish when a
 * manager (or owner) types their PIN on the same screen. The approver must
 * hold the permission, and for a discount a limit that covers it. Their PIN
 * counts toward their own 5 minute lock, the same as sign in.
 */
export const APPROVABLE_PERMISSIONS: readonly TPermission[] = [
  'bill.discount',
  'bill.cancel',
  'payment.refund',
];

export const isApprovable = (permission: TPermission): boolean =>
  APPROVABLE_PERMISSIONS.includes(permission);
