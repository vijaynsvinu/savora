import { describe, expect, it } from 'vitest';

import { buildErrorBody } from '../src/errors';
import {
  DEFAULT_NUMBERING,
  isSettingKey,
  numberingSettingSchema,
  SETTING_DEFINITIONS,
  SETTING_KEYS,
  taxSetupSchema,
} from '../src/settings';

describe('the setting definitions', () => {
  it('every default value passes its own schema', () => {
    for (const key of SETTING_KEYS) {
      const { schema, defaultValue } = SETTING_DEFINITIONS[key];

      expect(schema.safeParse(defaultValue).success, key).toBe(true);
    }
  });

  it('only the listed keys are settings, not names every object has', () => {
    expect(isSettingKey('tax.setup')).toBe(true);
    expect(isSettingKey('toString')).toBe(false);
    expect(isSettingKey('__proto__')).toBe(false);
    expect(isSettingKey('constructor')).toBe(false);
    expect(isSettingKey('made.up')).toBe(false);
  });

  it('refuses an unknown tax mode and a missing field', () => {
    const ok = {
      gstScheme: 'regular',
      priceMode: 'inclusive',
      roundOff: 'none',
    };

    expect(taxSetupSchema.safeParse(ok).success).toBe(true);
    expect(taxSetupSchema.safeParse({ ...ok, gstScheme: 'gst' }).success).toBe(
      false,
    );
    expect(taxSetupSchema.safeParse({ gstScheme: 'regular' }).success).toBe(
      false,
    );
  });
});

describe('the numbering setting', () => {
  const withBill = (bill: object) => ({
    ...DEFAULT_NUMBERING,
    bill: { ...DEFAULT_NUMBERING.bill, ...bill },
  });

  it('accepts a format that fits in 16 characters', () => {
    expect(
      numberingSettingSchema.safeParse(withBill({ prefix: 'MN' })).success,
    ).toBe(true);
    expect(
      numberingSettingSchema.safeParse(withBill({ prefix: 'ABCD', digits: 5 }))
        .success,
    ).toBe(true);
  });

  it('refuses a format that could pass 16 characters', () => {
    const result = numberingSettingSchema.safeParse(
      withBill({ prefix: 'ABCD', digits: 6 }),
    );

    expect(result.success).toBe(false);
  });

  it('refuses a bill that restarts daily, a bad prefix and a wrong digit count', () => {
    expect(
      numberingSettingSchema.safeParse(withBill({ restart: 'day' })).success,
    ).toBe(false);
    expect(
      numberingSettingSchema.safeParse(withBill({ prefix: 'M N' })).success,
    ).toBe(false);
    expect(
      numberingSettingSchema.safeParse(withBill({ digits: 3 })).success,
    ).toBe(false);
  });
});

describe('the address settings', () => {
  const schema = SETTING_DEFINITIONS['network.localUrl'].schema;

  it('keeps only the address part of a good http or https address', () => {
    expect(schema.parse('http://192.168.1.5:3000')).toBe(
      'http://192.168.1.5:3000',
    );
    expect(schema.parse('https://savora.example.com/')).toBe(
      'https://savora.example.com',
    );
    expect(schema.parse('https://savora.example.com/some/path?x=1')).toBe(
      'https://savora.example.com',
    );
    expect(schema.parse('')).toBe('');
  });

  it('refuses spaces, other kinds of address and sign-in details', () => {
    for (const bad of [
      'http://192.168.1.5:3000 oops',
      ' http://192.168.1.5:3000',
      'javascript:alert(1)',
      'ftp://files.example.com',
      'http://',
      'http://user:pass@192.168.1.5',
      'savora.example.com',
    ]) {
      expect(schema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe('the error body', () => {
  it('carries details only when there are some', () => {
    expect(buildErrorBody('a.b', 'Text')).toEqual({
      error: { code: 'a.b', message: 'Text' },
    });
    expect(buildErrorBody('a.b', 'Text', { version: 2 })).toEqual({
      error: { code: 'a.b', message: 'Text', details: { version: 2 } },
    });
  });
});
