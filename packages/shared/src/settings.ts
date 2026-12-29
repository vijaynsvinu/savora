import { z } from 'zod';

import { isBillNumberFormatAllowed } from './billNumber';
import { RULE_SETTINGS } from './rules/ruleSettings';
import type { TOrderType } from './status';

// One schema per setting key, so the server and every screen agree on what a value looks like
// (docs/specs/settings-business-tax-numbering.md). A setting holds JSON text in the database, so
// never put a secret, PIN or password in one. Each feature adds its own keys here when it is built.

export const taxSetupSchema = z.object({
  /** `regular`: GST on every bill. `composition`: no GST, a bill of supply. `none`: not registered. */
  gstScheme: z.enum(['regular', 'composition', 'none']),
  /** Menu prices already include the tax, or the tax is added on the bill. */
  priceMode: z.enum(['inclusive', 'exclusive']),
  roundOff: z.enum(['none', 'nearest_rupee']),
});

export type TTaxSetup = z.infer<typeof taxSetupSchema>;

export const DEFAULT_TAX_SETUP: TTaxSetup = {
  gstScheme: 'regular',
  priceMode: 'exclusive',
  roundOff: 'nearest_rupee',
};

const billNumberingSchema = z
  .object({
    prefix: z
      .string()
      .max(4)
      .regex(/^[A-Za-z0-9]*$/),
    yearPart: z.enum(['financial_year', 'date', 'none']),
    digits: z.number().int().min(4).max(6),
    /** GST bill numbers can't repeat in a financial year, so a bill never restarts daily. */
    restart: z.enum(['financial_year', 'never']),
  })
  .refine(
    (bill) =>
      isBillNumberFormatAllowed({
        prefix: bill.prefix,
        yearPart: bill.yearPart,
        digits: bill.digits,
      }),
    { message: 'The widest bill number must fit in 16 characters (GST).' },
  );

export const numberingSettingSchema = z.object({
  bill: billNumberingSchema,
  kot: z.object({
    prefix: z
      .string()
      .max(4)
      .regex(/^[A-Za-z0-9]*$/),
    restart: z.enum(['day', 'shift', 'never']),
  }),
});

export type TNumberingSetting = z.infer<typeof numberingSettingSchema>;

export const DEFAULT_NUMBERING: TNumberingSetting = {
  bill: {
    prefix: '',
    yearPart: 'financial_year',
    digits: 5,
    restart: 'financial_year',
  },
  kot: { prefix: 'K', restart: 'day' },
};

export const serviceStyleSchema = z.object({
  /** `table`: captains serve tables. `counter_token`: pay at the counter. `both`: everything. */
  style: z.enum(['table', 'counter_token', 'both']),
  tokens: z.object({
    firstNumber: z.number().int().min(1).max(9999),
    restartDaily: z.boolean(),
    screenOn: z.boolean(),
    payFirst: z.boolean(),
    /** A token bill asks for the number of guests. */
    askGuests: z.boolean(),
  }),
});

export type TServiceStyle = z.infer<typeof serviceStyleSchema>;

export const DEFAULT_SERVICE_STYLE: TServiceStyle = {
  style: 'both',
  tokens: {
    firstNumber: 1,
    restartDaily: true,
    screenOn: true,
    payFirst: true,
    askGuests: false,
  },
};

/** Which kinds of bill a style offers. Delivery is in every style. */
export function isOrderTypeOffered(
  style: TServiceStyle['style'],
  orderType: TOrderType,
): boolean {
  if (orderType === 'delivery') return true;
  if (orderType === 'table') return style !== 'counter_token';

  return style !== 'table';
}

/** The address part of a web address (`http://192.168.1.5:3000`), or undefined when it is not a plain http(s) address. */
function toOrigin(text: string): string | undefined {
  if (/\s/.test(text)) return undefined;

  try {
    const url = new URL(text);
    const isWeb = url.protocol === 'http:' || url.protocol === 'https:';

    return isWeb && !url.username && !url.password ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

/**
 * How the main computer is reached. Empty means "not set". Phones are sent here when they pair, so
 * it must be a plain http(s) address with no spaces or sign-in details. Only the address part is kept.
 */
const addressSchema = z
  .string()
  .max(200)
  .refine((value) => value === '' || toOrigin(value) !== undefined, {
    message:
      'Use an address like https://192.168.1.5 or https://savora.example.com',
  })
  .transform((value) => (value === '' ? '' : (toOrigin(value) ?? '')));

export const SETTING_DEFINITIONS = {
  'tax.setup': { schema: taxSetupSchema, defaultValue: DEFAULT_TAX_SETUP },
  numbering: {
    schema: numberingSettingSchema,
    defaultValue: DEFAULT_NUMBERING,
  },
  'service.style': {
    schema: serviceStyleSchema,
    defaultValue: DEFAULT_SERVICE_STYLE,
  },
  'network.localUrl': { schema: addressSchema, defaultValue: '' },
  'network.tunnelUrl': { schema: addressSchema, defaultValue: '' },
  'discount.limits': {
    schema: RULE_SETTINGS['discount.limits'].schema,
    defaultValue: {},
  },
  'customer.points': RULE_SETTINGS['customer.points'],
  'billing.rules': RULE_SETTINGS['billing.rules'],
  'leave.rules': RULE_SETTINGS['leave.rules'],
} as const satisfies Record<
  string,
  { schema: z.ZodType; defaultValue: unknown }
>;

export type TSettingKey = keyof typeof SETTING_DEFINITIONS;

export const SETTING_KEYS = Object.keys(SETTING_DEFINITIONS) as TSettingKey[];

export function isSettingKey(key: string): key is TSettingKey {
  return Object.hasOwn(SETTING_DEFINITIONS, key);
}

/** Where the value a screen sees comes from. */
export type TSettingScope = 'branch' | 'business' | 'default';

export interface ISetting {
  key: TSettingKey;
  value: unknown;
  /** 0 until this branch saves the setting once. Send it back with the next save. */
  version: number;
  scope: TSettingScope;
  /**
   * True when the person may not see this setting's value, so `value` is the default and not what
   * is saved. Shops' network addresses are shown only to people who manage settings or devices.
   */
  hidden?: true;
}

export type ISettings = Record<TSettingKey, ISetting>;

export const saveSettingBodySchema = z.object({
  value: z.unknown(),
  /** The version the screen was showing. An old one means someone saved since (409). */
  version: z.number().int().min(0),
});

export type TSaveSettingBody = z.infer<typeof saveSettingBodySchema>;

/**
 * Settings that not every role may read in full (security review, 29 Dec 2026): every role's
 * discount limits (only `role.manage` sees them all; others see their own role's), and the shop's
 * network addresses (only `settings.manage` or `device.manage`). Their `setting.changed` event
 * carries no value, and screens read `GET /settings` again.
 */
export const LIMITED_SETTING_KEYS: readonly TSettingKey[] = [
  'discount.limits',
  'network.localUrl',
  'network.tunnelUrl',
];

/**
 * What `setting.changed` carries, so every device updates at once. `value` is left out for the
 * keys in `LIMITED_SETTING_KEYS`: the screen reads `GET /settings` again for what it may see.
 */
export interface ISettingChangedPayload {
  key: TSettingKey;
  value?: unknown;
  version: number;
}
