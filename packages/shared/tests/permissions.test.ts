import { describe, expect, it } from 'vitest';

import { isPermission, PERMISSIONS } from '../src/permissions';

describe('permissions', () => {
  it('has no repeated keys and every key is area.action', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);

    for (const key of PERMISSIONS) {
      expect(key).toMatch(/^[a-z]+\.[a-z]+$/);
    }
  });

  it('knows a real key and refuses a made-up one', () => {
    expect(isPermission('bill.discount')).toBe(true);
    expect(isPermission('bill.fly')).toBe(false);
  });
});
