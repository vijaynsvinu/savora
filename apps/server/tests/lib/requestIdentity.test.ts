import type { Request } from 'express';
import { describe, expect, it } from 'vitest';

import { getSignedInStaff } from '../../src/lib/auth';
import { getRequestDevice } from '../../src/lib/deviceAuth';

// A route that forgot its sign-in check must refuse with 401, not crash with a 500
describe('reading who made a request', () => {
  it('getSignedInStaff answers 401 when no sign-in check ran', () => {
    expect(() => getSignedInStaff({} as Request)).toThrow(
      expect.objectContaining({ statusCode: 401, code: 'auth.unauthorized' }),
    );
  });

  it('getRequestDevice answers 401 when no device check ran', () => {
    expect(() => getRequestDevice({} as Request)).toThrow(
      expect.objectContaining({ statusCode: 401, code: 'auth.unauthorized' }),
    );
  });

  it('both return what the checks set', () => {
    const staff = { staffId: 's', branchId: 'b' };
    const device = { id: 'd', branchId: 'b' };
    const req = { staff, device } as unknown as Request;

    expect(getSignedInStaff(req)).toBe(staff);
    expect(getRequestDevice(req)).toBe(device);
  });
});
