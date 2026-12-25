import { describe, expect, it } from 'vitest';

import { PERMISSIONS } from '../../src/permissions';
import {
  APPROVABLE_PERMISSIONS,
  DEFAULT_ROLES,
  getDefaultRole,
} from '../../src/rules/roles';

describe('default roles', () => {
  it('gives the owner every permission and locks the role', () => {
    const owner = getDefaultRole('owner');

    expect([...owner.permissions].sort()).toEqual([...PERMISSIONS].sort());
    expect(owner.locked).toBe(true);
  });

  it('leaves only role.manage and branch.all out for the manager', () => {
    const manager = getDefaultRole('manager');

    expect(PERMISSIONS.filter((p) => !manager.permissions.includes(p))).toEqual(
      ['role.manage', 'branch.all'],
    );
  });

  it('uses only known permission keys, each once', () => {
    for (const role of DEFAULT_ROLES) {
      expect(new Set(role.permissions).size).toBe(role.permissions.length);
      for (const permission of role.permissions) {
        expect(PERMISSIONS).toContain(permission);
      }
    }
  });

  it('keeps money-out and settings actions away from cashier, captain, cook and helper', () => {
    for (const key of ['cashier', 'captain', 'cook', 'helper'] as const) {
      const permissions = getDefaultRole(key).permissions;

      for (const guarded of [
        'bill.cancel',
        'payment.refund',
        'settings.manage',
        'role.manage',
        'device.manage',
        'payroll.manage',
      ] as const) {
        expect(permissions).not.toContain(guarded);
      }
    }
  });

  it('gives the helper no permissions (attendance only)', () => {
    expect(getDefaultRole('helper').permissions).toEqual([]);
  });

  it('only lets known keys be approved with a manager PIN', () => {
    for (const permission of APPROVABLE_PERMISSIONS) {
      expect(PERMISSIONS).toContain(permission);
    }
  });
});
