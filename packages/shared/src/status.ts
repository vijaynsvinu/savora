import { z } from 'zod';

// Values from the feature plan data model. The Prisma schema stores them as text.

export const ORDER_TYPES = ['table', 'token', 'parcel', 'delivery'] as const;
export type TOrderType = (typeof ORDER_TYPES)[number];
export const orderTypeSchema = z.enum(ORDER_TYPES);

export const ORDER_STATUSES = ['open', 'held', 'billed', 'cancelled'] as const;
export type TOrderStatus = (typeof ORDER_STATUSES)[number];
export const orderStatusSchema = z.enum(ORDER_STATUSES);

export const TOKEN_KINDS = ['eat_here', 'parcel'] as const;
export type TTokenKind = (typeof TOKEN_KINDS)[number];
export const tokenKindSchema = z.enum(TOKEN_KINDS);

export const TABLE_STATUSES = [
  'free',
  'ordering',
  'eating',
  'food_ready',
  'wants_bill',
  'late',
] as const;
export type TTableStatus = (typeof TABLE_STATUSES)[number];
export const tableStatusSchema = z.enum(TABLE_STATUSES);

export const KOT_TYPES = ['new', 'additional', 'cancel'] as const;
export type TKotType = (typeof KOT_TYPES)[number];
export const kotTypeSchema = z.enum(KOT_TYPES);

export const KOT_LANES = ['new', 'cooking', 'ready', 'picked_up'] as const;
export type TKotLane = (typeof KOT_LANES)[number];
export const kotLaneSchema = z.enum(KOT_LANES);

export const PAYMENT_METHODS = ['cash', 'upi', 'card'] as const;
export type TPaymentMethod = (typeof PAYMENT_METHODS)[number];
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);

export const DEVICE_STATUSES = ['pending', 'approved', 'blocked'] as const;
export type TDeviceStatus = (typeof DEVICE_STATUSES)[number];
export const deviceStatusSchema = z.enum(DEVICE_STATUSES);

export const NOTIFICATION_KINDS = [
  'kitchen',
  'stock',
  'system',
  'staff',
] as const;
export type TNotificationKind = (typeof NOTIFICATION_KINDS)[number];
export const notificationKindSchema = z.enum(NOTIFICATION_KINDS);

export const NUMBER_SERIES = ['bill', 'kot', 'token'] as const;
export type TNumberSeries = (typeof NUMBER_SERIES)[number];
export const numberSeriesSchema = z.enum(NUMBER_SERIES);

export const SYNC_OPERATIONS = ['create', 'update', 'delete'] as const;
export type TSyncOperation = (typeof SYNC_OPERATIONS)[number];
export const syncOperationSchema = z.enum(SYNC_OPERATIONS);

export const STAFF_STATUSES = ['active', 'inactive'] as const;
export type TStaffStatus = (typeof STAFF_STATUSES)[number];
export const staffStatusSchema = z.enum(STAFF_STATUSES);
