import { describe, expect, it } from 'vitest';

import { isUuid, newId } from '../src/ids';

describe('ids', () => {
  it('makes a different valid uuid each time', () => {
    const first = newId();

    expect(isUuid(first)).toBe(true);
    expect(newId()).not.toBe(first);
  });

  it('refuses text that is not a uuid', () => {
    expect(isUuid('123')).toBe(false);
    expect(isUuid('')).toBe(false);
  });
});
