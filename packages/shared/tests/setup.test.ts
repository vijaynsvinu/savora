import { describe, expect, it } from 'vitest';

import {
  MAX_SETUP_STAFF,
  peopleStepBodySchema,
  SETUP_CODE_HEADER,
  SETUP_STEPS,
  taxStepBodySchema,
} from '../src/setup';

const owner = {
  name: 'Ravi',
  phone: null,
  username: 'ravi',
  password: 'ravi-password-1',
  pin: '1111',
};

describe('first-run setup schemas', () => {
  it('names the steps this version can save and the header for the code', () => {
    expect(SETUP_STEPS).toEqual(['restaurant', 'tax', 'people', 'menu']);
    expect(SETUP_CODE_HEADER).toBe('x-setup-code');
  });

  it('accepts an owner and staff with every role but owner', () => {
    const body = {
      owner,
      staff: [
        { name: 'Asha', roleKey: 'cashier', pin: '1234' },
        { name: 'Kumar', roleKey: 'cook', pin: '123456' },
      ],
    };

    expect(peopleStepBodySchema.safeParse(body).success).toBe(true);
  });

  it('refuses a second owner, a weak password, a bad PIN and too many staff', () => {
    const attempts = [
      { owner, staff: [{ name: 'X', roleKey: 'owner', pin: '1234' }] },
      { owner: { ...owner, password: 'short' }, staff: [] },
      { owner: { ...owner, pin: '12' }, staff: [] },
      { owner: { ...owner, username: 'Has Space' }, staff: [] },
      {
        owner,
        staff: Array.from({ length: MAX_SETUP_STAFF + 1 }, () => ({
          name: 'P',
          roleKey: 'helper',
          pin: '1234',
        })),
      },
    ];

    for (const attempt of attempts) {
      expect(peopleStepBodySchema.safeParse(attempt).success).toBe(false);
    }
  });

  it('takes the three GST schemes and refuses another', () => {
    for (const gstScheme of ['regular', 'composition', 'none']) {
      expect(
        taxStepBodySchema.safeParse({
          tax: { gstScheme, priceMode: 'inclusive', roundOff: 'none' },
        }).success,
      ).toBe(true);
    }

    expect(
      taxStepBodySchema.safeParse({
        tax: { gstScheme: 'other', priceMode: 'inclusive', roundOff: 'none' },
      }).success,
    ).toBe(false);
  });
});
