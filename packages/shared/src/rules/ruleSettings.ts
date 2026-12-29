import { z } from 'zod';

// Business rules the docs don't decide yet. Each one is a setting with a
// sensible default, so the app works now and the owner can change it later
// without a new version. docs/rules/README.md lists them as open questions.
// Each key is saved with `PUT /settings/:key` like every other setting
// (docs/specs/settings-business-tax-numbering.md).

const percentBp = z.number().int().min(0).max(10000);
const amountPaise = z.number().int().min(0).max(1_000_000_000);

// ---- discount.limits ----

export const discountLimitSchema = z.object({
  /** Most percent this role may give without help. 10% is 1000. */
  maxPercentBp: percentBp,
  /** Most flat amount this role may give without help, in paise. Null means no limit. */
  maxFlatPaise: amountPaise.nullable(),
});

export type TDiscountLimit = z.infer<typeof discountLimitSchema>;

/** One limit per role id. A role with `bill.discount` and no row here may give none without approval. */
export const discountLimitsSettingSchema = z.record(
  z.uuid(),
  discountLimitSchema,
);

/** The starting limits by default role, turned into role ids by first-run setup. Owner has no limit. */
export const DEFAULT_DISCOUNT_LIMITS = {
  owner: { maxPercentBp: 10000, maxFlatPaise: null },
  manager: { maxPercentBp: 5000, maxFlatPaise: 100_000 },
  cashier: { maxPercentBp: 1000, maxFlatPaise: 10_000 },
} as const satisfies Record<string, TDiscountLimit>;

/**
 * A percent up to this keeps covering dishes added later. Above it, the discount stays at the
 * rupees it was given for. It is the smallest percent any role may give, so the cashier's.
 */
export const getUncappedPercentBp = (
  limits: Readonly<Record<string, TDiscountLimit>>,
): number => {
  const percents = Object.values(limits)
    .map((limit) => limit.maxPercentBp)
    .filter((percent) => percent > 0);

  return percents.length ? Math.min(...percents) : 0;
};

/** What the limit is checked against: the bill's totals and the discounts on it. */
export interface IDiscountedBill {
  subtotalPaise: number;
  discountPaise: number;
  discounts: readonly {
    type: 'percent' | 'flat';
    value: number;
    amountPaise: number;
  }[];
}

/**
 * True when one person's limit covers every discount on the bill together, so discounting dish
 * after dish can't get past it. Each percent is within the percent limit, the flat amounts are
 * within the flat limit, and all of it is within the percent limit of the bill, so typing rupees
 * can't get round the percent cap (₹100 off a ₹150 bill is 67%).
 */
export const isDiscountWithinLimit = (
  limit: TDiscountLimit | undefined,
  bill: IDiscountedBill,
): boolean => {
  if (bill.discounts.length === 0) return true;
  if (!limit) return false;

  const percents = bill.discounts.filter((each) => each.type === 'percent');
  const flatPaise = bill.discounts
    .filter((each) => each.type === 'flat')
    .reduce((sum, each) => sum + each.amountPaise, 0);
  // Each percent discount rounds on its own, by up to a paisa
  const allowedPaise =
    Math.round((bill.subtotalPaise * limit.maxPercentBp) / 10_000) +
    percents.length;

  return (
    percents.every((each) => each.value <= limit.maxPercentBp) &&
    (limit.maxFlatPaise === null || flatPaise <= limit.maxFlatPaise) &&
    bill.discountPaise <= allowedPaise
  );
};

// ---- customer.points ----

export const customerPointsSettingSchema = z.object({
  /** Off until the owner sets a rule: no points are earned and the points line is hidden. */
  enabled: z.boolean(),
  /** Rupees spent for one point, in paise. 10000 means one point for every ₹100. */
  spendPaisePerPoint: z.number().int().min(100).max(10_000_000),
  /** Points are counted on the bill total (with GST) or on the taxable value. */
  earnOn: z.enum(['total', 'taxable_value']),
  /** What one point is worth when used, in paise. */
  pointValuePaise: z.number().int().min(1).max(100_000),
  /** The fewest points that can be used on one bill. */
  minPointsToUse: z.number().int().min(0).max(100_000),
  /** Used points come off the bill as a discount (so GST is on the lower amount). */
  useAs: z.literal('discount'),
});

export type TCustomerPointsSetting = z.infer<
  typeof customerPointsSettingSchema
>;

export const DEFAULT_CUSTOMER_POINTS: TCustomerPointsSetting = {
  enabled: false,
  spendPaisePerPoint: 10_000,
  earnOn: 'total',
  pointValuePaise: 100,
  minPointsToUse: 50,
  useAs: 'discount',
};

/** Points a paid bill earns. Whole points only, rounded down, so a cancel can take back exactly what was given. */
export const calculatePointsEarned = (
  setting: TCustomerPointsSetting,
  bill: { totalPaise: number; taxableValuePaise: number },
): number => {
  if (!setting.enabled) return 0;

  const basePaise =
    setting.earnOn === 'total' ? bill.totalPaise : bill.taxableValuePaise;

  return Math.max(0, Math.floor(basePaise / setting.spendPaisePerPoint));
};

// ---- billing.rules ----

export const CANCEL_REASONS = [
  'Wrong item entered',
  'Customer changed their mind',
  'Wrong table or token',
  'Dish not available',
  'Taking too long',
  'Quality complaint',
  'Duplicate bill',
  'Other',
] as const;

export const billingRulesSettingSchema = z.object({
  /** Taking a dish off after it was sent to the kitchen needs a manager PIN as well as a reason. */
  sentDishCancelNeedsApproval: z.boolean(),
  /** How many business days back a paid bill may be cancelled. 0 means today only. */
  billCancelMaxDaysBack: z.number().int().min(0).max(365),
  /** When a paid bill is cancelled, how the money is treated in the cash book and day close. */
  cancelledBillMoney: z.enum(['given_back', 'moved_to_new_bill']),
  /** Which date a bill after midnight belongs to: the date its shift opened, or the calendar date. */
  businessDate: z.enum(['shift_opened', 'calendar']),
  /** Card payments must carry the slip's reference number. */
  cardNeedsReference: z.boolean(),
  /** Reasons offered when cancelling a dish or a bill. */
  cancelReasons: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
});

export type TBillingRulesSetting = z.infer<typeof billingRulesSettingSchema>;

export const DEFAULT_BILLING_RULES: TBillingRulesSetting = {
  sentDishCancelNeedsApproval: true,
  billCancelMaxDaysBack: 0,
  cancelledBillMoney: 'given_back',
  businessDate: 'shift_opened',
  cardNeedsReference: false,
  cancelReasons: [...CANCEL_REASONS],
};

// ---- leave.rules ----

export const leaveRulesSettingSchema = z.object({
  /** The month the leave year starts: 1 is January, 4 is April. */
  yearStartsInMonth: z.number().int().min(1).max(12),
  allowHalfDays: z.boolean(),
  /** Unused days move to the next leave year, up to this many per leave type. 0 means none. */
  carryForwardMaxDays: z.number().int().min(0).max(365),
});

export type TLeaveRulesSetting = z.infer<typeof leaveRulesSettingSchema>;

export const DEFAULT_LEAVE_RULES: TLeaveRulesSetting = {
  yearStartsInMonth: 1,
  allowHalfDays: true,
  carryForwardMaxDays: 0,
};

/** The rule settings this file adds, by key, with their default values. */
export const RULE_SETTINGS = {
  'discount.limits': { schema: discountLimitsSettingSchema },
  'customer.points': {
    schema: customerPointsSettingSchema,
    defaultValue: DEFAULT_CUSTOMER_POINTS,
  },
  'billing.rules': {
    schema: billingRulesSettingSchema,
    defaultValue: DEFAULT_BILLING_RULES,
  },
  'leave.rules': {
    schema: leaveRulesSettingSchema,
    defaultValue: DEFAULT_LEAVE_RULES,
  },
} as const;
