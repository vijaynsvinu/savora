import { z } from 'zod';

/**
 * Error codes the server sends. A code is `area.problem`.
 * The apps show the text from the translation key `errors.<code>`.
 * Each module adds its own codes here when it needs them.
 */
export const ERROR_CODES = [
  'validation.failed',
  'auth.unauthorized',
  'auth.forbidden',
  'auth.invalid_pin',
  'auth.invalid_credentials',
  'auth.pin_locked',
  'auth.device_pin_locked',
  'rate.too_many_tries',
  'device.not_approved',
  'device.code_invalid',
  'setting.unknown',
  'setting.changed_elsewhere',
  'setting.numbering_locked',
  'setup.done',
  'setup.code_invalid',
  'setup.restaurant_first',
  'setup.not_ready',
  'menu.code_taken',
  'menu.not_empty',
  'menu.category_not_empty',
  'menu.category_cycle',
  'menu.unknown_reference',
  'menu.photo_invalid',
  'menu.used_in_combo',
  'menu.is_combo',
  'menu.combo_in_combo',
  'import.not_excel',
  'import.too_big',
  'import.too_many_rows',
  'import.missing_columns',
  'import.expired',
  'import.stale',
  'dish.unavailable',
  'dish.not_served_now',
  'tax_rate.in_use',
  'layout.changed',
  'table.in_use',
  'printer.in_use',
  'station.in_use',
  'shift.already_open',
  'shift.not_open',
  'table.occupied',
  'order.no_table',
  'order.moved',
  'order.delivery_needs_phone',
  'discount.needs_approval',
  'discount.over_limit',
  'discount.too_large',
  'discount.remove_first',
  'order.closed',
  'order.not_open',
  'order.not_held',
  'order.held',
  'order.empty',
  'order.unsent_items',
  'order.no_customer',
  'points.off',
  'points.too_few',
  'points.bill_too_small',
  'payment.amount_mismatch',
  'bill.number_too_long',
  'bill.already_cancelled',
  'cancel.needs_approval',
  'cancel.reason_unknown',
  'branch.fssai_missing',
  'line.sent',
  'service_style.not_allowed',
  'service_style.open_tables',
  'request.not_found',
  'request.conflict',
  'request.id_reused',
  'server.internal',
] as const;

export type TErrorCode = (typeof ERROR_CODES)[number];

export const errorCodeSchema = z.enum(ERROR_CODES);

/** The body of every error answer: `{ error: { code, message } }`. */
export const apiErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    /** Extra facts for the screen, like the current value after a 409. */
    details: z.unknown().optional(),
  }),
});

export type TApiErrorBody = z.infer<typeof apiErrorBodySchema>;

export function buildErrorBody(
  code: string,
  message: string,
  details?: unknown,
): TApiErrorBody {
  return {
    error: { code, message, ...(details === undefined ? {} : { details }) },
  };
}
