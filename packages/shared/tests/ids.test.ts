import { afterEach, describe, expect, it, vi } from 'vitest';

import { getIdCreatedAt, isUuid, newId } from '../src/ids';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ids', () => {
  it('makes a different valid uuid each time', () => {
    const first = newId();

    expect(isUuid(first)).toBe(true);
    expect(newId()).not.toBe(first);
  });

  it('makes version 7 ids', () => {
    expect(newId()[14]).toBe('7');
  });

  it('sorts later ids after earlier ones, even inside one millisecond', () => {
    const ids = Array.from({ length: 5000 }, () => newId());

    expect([...ids].sort()).toEqual(ids);
  });

  it('keeps the order across milliseconds', async () => {
    const earlier = newId();

    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(newId() > earlier).toBe(true);
  });

  it('reads the creation time back out of an id', () => {
    const before = Date.now();
    const id = newId();
    const after = Date.now();
    const createdAt = getIdCreatedAt(id)?.getTime() ?? 0;

    expect(createdAt).toBeGreaterThanOrEqual(before);
    expect(createdAt).toBeLessThanOrEqual(after);
    expect(getIdCreatedAt('00000000-0000-4000-8000-000000000001')).toBeNull();
    expect(getIdCreatedAt('nonsense')).toBeNull();
  });

  it('works on a plain http page, where crypto.randomUUID does not exist', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: globalThis.crypto.getRandomValues.bind(
        globalThis.crypto,
      ),
    });

    expect(isUuid(newId())).toBe(true);
  });

  it('refuses text that is not a uuid, and agrees with the Zod schema', () => {
    expect(isUuid('123')).toBe(false);
    expect(isUuid('')).toBe(false);
    // right shape, wrong version or variant bits: the API would refuse these too
    expect(isUuid('12345678-1234-9234-8234-123456789012')).toBe(false);
    expect(isUuid('12345678-1234-4234-c234-123456789012')).toBe(false);
  });

  it('still accepts the fixed sample ids and older random (v4) ids', () => {
    expect(isUuid('00000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isUuid('3b241101-e2bb-4255-8caf-4136c566a962')).toBe(true);
  });
});
