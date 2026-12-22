import { describe, expect, it } from 'vitest';

import { formatKotNumber } from '../src/billNumber';
import {
  MAX_TAX_RATE_BP,
  MAX_TAX_RATES,
  saveBranchBodySchema,
  saveBusinessBodySchema,
  saveTaxRatesBodySchema,
} from '../src/business';
import { LIVE_EVENT_TYPES } from '../src/events';
import { newId } from '../src/ids';

const branch = {
  name: 'Main',
  address: '12 Temple Road',
  city: 'Mysuru',
  state: 'Karnataka',
  pinCode: '570001',
  phone: '9876543210',
  email: null,
  fssaiNo: null,
  upiId: null,
};

describe('business details', () => {
  it('takes a name, an optional bill name and a GSTIN', () => {
    const body = saveBusinessBodySchema.parse({
      name: ' Mane Nanna ',
      nameOnBills: null,
      gstin: '29ABCDE1234F1Z5',
    });

    expect(body.name).toBe('Mane Nanna');
    expect(
      saveBusinessBodySchema.safeParse({
        name: 'A',
        nameOnBills: null,
        gstin: '1',
      }).success,
    ).toBe(false);
  });
});

describe('branch details', () => {
  it('accepts a full branch and an UPI id', () => {
    expect(saveBranchBodySchema.safeParse(branch).success).toBe(true);
    expect(
      saveBranchBodySchema.safeParse({ ...branch, upiId: 'mn@okicici' })
        .success,
    ).toBe(true);
  });

  it('refuses a short PIN code, a bad phone and a bad UPI id', () => {
    for (const change of [
      { pinCode: '5700' },
      { phone: '123' },
      { upiId: 'nope' },
    ]) {
      expect(
        saveBranchBodySchema.safeParse({ ...branch, ...change }).success,
      ).toBe(false);
    }
  });
});

describe('GST rates', () => {
  const rate = { id: newId(), name: 'GST 5%', rateBp: 500 };

  it('keeps the limits in one place', () => {
    expect(MAX_TAX_RATE_BP).toBe(2800);
    expect(MAX_TAX_RATES).toBe(20);
  });

  it('accepts 0% and 28%, and refuses 28.01% and negative rates', () => {
    for (const rateBp of [0, 2800]) {
      expect(
        saveTaxRatesBodySchema.safeParse({ rates: [{ ...rate, rateBp }] })
          .success,
      ).toBe(true);
    }

    for (const rateBp of [2801, -1, 5.5]) {
      expect(
        saveTaxRatesBodySchema.safeParse({ rates: [{ ...rate, rateBp }] })
          .success,
      ).toBe(false);
    }
  });

  it('refuses repeated ids and repeated names, whatever the letter case', () => {
    const other = { id: newId(), name: 'GST 12%', rateBp: 1200 };

    expect(
      saveTaxRatesBodySchema.safeParse({
        rates: [rate, { ...other, id: rate.id }],
      }).success,
    ).toBe(false);
    expect(
      saveTaxRatesBodySchema.safeParse({
        rates: [rate, { ...other, name: 'gst 5%' }],
      }).success,
    ).toBe(false);
    expect(
      saveTaxRatesBodySchema.safeParse({ rates: [rate, other] }).success,
    ).toBe(true);
  });

  it('refuses an empty list, so one save cannot remove every rate', () => {
    expect(saveTaxRatesBodySchema.safeParse({ rates: [] }).success).toBe(false);
  });

  it('refuses more than 20 rates', () => {
    const rates = Array.from({ length: MAX_TAX_RATES + 1 }, (_, index) => ({
      id: newId(),
      name: `Rate ${index}`,
      rateBp: index,
    }));

    expect(saveTaxRatesBodySchema.safeParse({ rates }).success).toBe(false);
  });
});

describe('KOT numbers and the business event', () => {
  it('writes K-125 with a prefix and 125 without', () => {
    expect(formatKotNumber('K', 125)).toBe('K-125');
    expect(formatKotNumber('', 125)).toBe('125');
  });

  it('has the business.changed live event', () => {
    expect(LIVE_EVENT_TYPES).toContain('business.changed');
  });
});
