import { describe, expect, it } from 'vitest';

import { parseUtcIso } from '../src/time';

describe('parseUtcIso refuses dates that do not exist', () => {
  it('refuses 31 February and hour 24', () => {
    expect(parseUtcIso('2026-02-31T10:00:00Z')).toBeNull();
    expect(parseUtcIso('2026-12-22T24:00:00Z')).toBeNull();
  });

  it('refuses seconds and minutes that would roll over', () => {
    expect(parseUtcIso('2026-12-22T10:30:75Z')).toBeNull();
    expect(parseUtcIso('2026-12-22T10:60:00Z')).toBeNull();
    expect(parseUtcIso('2026-12-22T10:30:60Z')).toBeNull();
  });

  it('still reads real times', () => {
    expect(parseUtcIso('2026-12-22T08:30:00.000Z')?.toISOString()).toBe(
      '2026-12-22T08:30:00.000Z',
    );
    expect(parseUtcIso('2028-02-29T23:59:59Z')).not.toBeNull();
  });
});
