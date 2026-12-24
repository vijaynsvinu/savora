import { z } from 'zod';

import { INDIA_UTC_OFFSET_MINUTES } from './time';

// When a dish or combo can be ordered (docs/specs/menu-availability.md, "Serving times"). The times
// are the branch's wall clock, not UTC moments: "Lunch 12:00 to 15:30" is the same every day.

export const WEEKDAYS = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
] as const;
export type TWeekday = (typeof WEEKDAYS)[number];

export const MAX_SERVING_TIMES = 6;

export const timeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 07:30.');

export const servingTimeSchema = z
  .object({
    /** Like Lunch or Dinner. */
    name: z.string().trim().min(1).max(30),
    from: timeOfDaySchema,
    /** Not included. A time before `from` runs past midnight. */
    to: timeOfDaySchema,
  })
  .refine((time) => time.from !== time.to, {
    message: 'The start and the end cannot be the same.',
    path: ['to'],
  });

export const servingSchema = z.object({
  /** None means all day. */
  times: z.array(servingTimeSchema).max(MAX_SERVING_TIMES),
  days: z
    .array(z.enum(WEEKDAYS))
    .min(1)
    .refine((days) => new Set(days).size === days.length, {
      message: 'A day can be listed once.',
    }),
});

export type TServing = z.infer<typeof servingSchema>;

/** Every day, all day: what a dish has until someone limits it. */
export const ALWAYS_SERVED: TServing = { times: [], days: [...WEEKDAYS] };

/**
 * Whether it can be ordered at the moment of `date`. A time is from its start up to, not including,
 * its end. One that runs past midnight belongs to the day it started. Billing, captain phones and the
 * server's bill check all use this.
 */
export function isServedAt(
  serving: TServing,
  date: Date,
  utcOffsetMinutes: number = INDIA_UTC_OFFSET_MINUTES,
): boolean {
  const local = new Date(date.getTime() + utcOffsetMinutes * 60_000);
  const time = local.toISOString().slice(11, 16);
  // JavaScript starts the week on Sunday; this list starts on Monday
  const day = (local.getUTCDay() + 6) % 7;
  const today = serving.days.includes(WEEKDAYS[day]!);
  const yesterday = serving.days.includes(WEEKDAYS[(day + 6) % 7]!);

  if (serving.times.length === 0) return today;

  // "HH:MM" text compares in time order
  return serving.times.some(({ from, to }) =>
    from < to
      ? today && time >= from && time < to
      : (today && time >= from) || (yesterday && time < to),
  );
}
