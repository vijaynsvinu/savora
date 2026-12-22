import type { IStaffContext } from '@savora/shared';
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';

import { signStaffToken, verifyStaffToken } from '../../src/lib/jwt';
import { hashSecret, verifySecret } from '../../src/lib/passwords';

const secret = 'test-secret-test-secret-test-secret-1234';
const context: IStaffContext = {
  staffId: 'staff-1',
  branchId: 'branch-1',
  roleId: 'role-1',
  permissions: ['bill.create', 'bill.discount'],
};

describe('hashSecret and verifySecret', () => {
  it('accepts the right secret and refuses a wrong one', async () => {
    const hash = await hashSecret('1234');

    expect(await verifySecret('1234', hash)).toBe(true);
    expect(await verifySecret('1235', hash)).toBe(false);
  });

  it('never stores the secret and salts every hash differently', async () => {
    const first = await hashSecret('1234');
    const second = await hashSecret('1234');

    expect(first).not.toContain('1234');
    expect(first).not.toBe(second);
  });

  it('refuses a stored value it does not understand', async () => {
    expect(await verifySecret('1234', 'plain-text')).toBe(false);
    expect(await verifySecret('1234', '')).toBe(false);
  });
});

describe('staff tokens', () => {
  it('carries who signed in and what they may do, for 12 hours', async () => {
    const now = new Date('2026-12-22T08:00:00Z');
    const { token, expiresAt } = await signStaffToken(secret, context, now);

    expect(expiresAt.toISOString()).toBe('2026-12-22T20:00:00.000Z');
    expect(await verifyStaffToken(secret, token, now)).toEqual(context);
  });

  it('is refused after the 12 hours', async () => {
    const now = new Date('2026-12-22T08:00:00Z');
    const { token } = await signStaffToken(secret, context, now);

    await expect(
      verifyStaffToken(secret, token, new Date('2026-12-22T20:00:01Z')),
    ).rejects.toMatchObject({ statusCode: 401, code: 'auth.unauthorized' });
  });

  it('is refused with another secret or after a change', async () => {
    const { token } = await signStaffToken(secret, context);
    const [header, payload, signature] = token.split('.');
    const changedPayload = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(payload!, 'base64url').toString()),
        permissions: ['role.manage'],
      }),
    ).toString('base64url');

    await expect(
      verifyStaffToken('another-secret-another-secret-12345', token),
    ).rejects.toMatchObject({ statusCode: 401 });
    await expect(
      verifyStaffToken(secret, `${header}.${changedPayload}.${signature}`),
    ).rejects.toMatchObject({ statusCode: 401 });
    await expect(verifyStaffToken(secret, 'nonsense')).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it('is refused when it is not signed with HS256', async () => {
    const other = await new SignJWT({
      branchId: 'b',
      roleId: 'r',
      permissions: [],
    })
      .setProtectedHeader({ alg: 'HS512' })
      .setSubject('staff-1')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(secret));

    await expect(verifyStaffToken(secret, other)).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it('is refused when a permission is not in the list', async () => {
    const forged = await new SignJWT({
      branchId: 'b',
      roleId: 'r',
      permissions: ['everything.allowed'],
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('staff-1')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(secret));

    await expect(verifyStaffToken(secret, forged)).rejects.toMatchObject({
      statusCode: 401,
    });
  });
});
