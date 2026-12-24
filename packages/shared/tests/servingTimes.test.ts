import { describe, expect, it } from 'vitest';

import {
  ALWAYS_SERVED,
  isServedAt,
  servingSchema,
  type TServing,
} from '../src/servingTimes';

// 2026-12-26 is a Saturday. India is 5 hours 30 minutes ahead of UTC.
const india = (day: number, time: string) =>
  new Date(`2026-12-${day}T${time}:00+05:30`);

const lunchAndDinner: TServing = {
  ...ALWAYS_SERVED,
  times: [
    { name: 'Lunch', from: '12:00', to: '15:30' },
    { name: 'Dinner', from: '19:00', to: '23:00' },
  ],
};

const saturdayNight: TServing = {
  days: ['sat'],
  times: [{ name: 'Late', from: '19:00', to: '01:00' }],
};

describe('isServedAt', () => {
  it('serves all day, every day when nothing is set', () => {
    expect(isServedAt(ALWAYS_SERVED, india(26, '00:00'))).toBe(true);
    expect(isServedAt(ALWAYS_SERVED, india(27, '23:59'))).toBe(true);
  });

  it('includes the start of a time and leaves out its end', () => {
    expect(isServedAt(lunchAndDinner, india(26, '11:59'))).toBe(false);
    expect(isServedAt(lunchAndDinner, india(26, '12:00'))).toBe(true);
    expect(isServedAt(lunchAndDinner, india(26, '15:29'))).toBe(true);
    expect(isServedAt(lunchAndDinner, india(26, '15:30'))).toBe(false);
    expect(isServedAt(lunchAndDinner, india(26, '19:00'))).toBe(true);
    expect(isServedAt(lunchAndDinner, india(26, '23:00'))).toBe(false);
  });

  it('follows the days', () => {
    const weekends: TServing = { times: [], days: ['sat', 'sun'] };

    expect(isServedAt(weekends, india(26, '12:00'))).toBe(true);
    expect(isServedAt(weekends, india(27, '12:00'))).toBe(true);
    expect(isServedAt(weekends, india(28, '12:00'))).toBe(false);
  });

  it('runs a time past midnight on the day it started', () => {
    expect(isServedAt(saturdayNight, india(26, '23:59'))).toBe(true);
    // Sunday, just after midnight: still Saturday night
    expect(isServedAt(saturdayNight, india(27, '00:30'))).toBe(true);
    expect(isServedAt(saturdayNight, india(27, '01:00'))).toBe(false);
    // Saturday, just after midnight: that is Friday night
    expect(isServedAt(saturdayNight, india(26, '00:30'))).toBe(false);
    expect(isServedAt(saturdayNight, india(27, '19:00'))).toBe(false);
  });

  it('wraps from Sunday night into Monday', () => {
    const sundayNight: TServing = { ...saturdayNight, days: ['sun'] };

    expect(isServedAt(sundayNight, india(28, '00:30'))).toBe(true);
  });

  it('can end exactly at midnight', () => {
    const evening: TServing = {
      ...ALWAYS_SERVED,
      times: [{ name: 'Evening', from: '18:00', to: '00:00' }],
    };

    expect(isServedAt(evening, india(26, '23:59'))).toBe(true);
    expect(isServedAt(evening, india(27, '00:00'))).toBe(false);
  });

  it('uses the India date when the UTC date is still the day before', () => {
    const sundayOnly: TServing = { times: [], days: ['sun'] };

    // 20:00 UTC on Saturday is 01:30 on Sunday in India
    expect(isServedAt(sundayOnly, new Date('2026-12-26T20:00:00Z'))).toBe(true);
    expect(isServedAt(sundayOnly, new Date('2026-12-26T20:00:00Z'), 0)).toBe(
      false,
    );
  });
});

describe('servingSchema', () => {
  const time = { name: 'Lunch', from: '12:00', to: '15:30' };
  const accepts = (value: unknown) => servingSchema.safeParse(value).success;

  it('accepts no times, several times, and a time past midnight', () => {
    expect(accepts(ALWAYS_SERVED)).toBe(true);
    expect(accepts(lunchAndDinner)).toBe(true);
    expect(accepts(saturdayNight)).toBe(true);
  });

  it('refuses a wrong time, the same start and end, no day and a repeated day', () => {
    const bad = [
      { from: '24:00' },
      { from: '7:00' },
      { to: '12:60' },
      { to: '12:00' },
      { name: ' ' },
    ];

    for (const over of bad) {
      expect(accepts({ ...ALWAYS_SERVED, times: [{ ...time, ...over }] })).toBe(
        false,
      );
    }

    expect(accepts({ times: [], days: [] })).toBe(false);
    expect(accepts({ times: [], days: ['mon', 'mon'] })).toBe(false);
    expect(
      accepts({
        ...ALWAYS_SERVED,
        times: Array.from({ length: 7 }, () => time),
      }),
    ).toBe(false);
  });
});
