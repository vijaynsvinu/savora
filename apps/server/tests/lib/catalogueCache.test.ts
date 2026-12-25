import type { IMenuCatalogue } from '@savora/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearCatalogueCache,
  readCachedCatalogue,
  type IBuiltCatalogue,
} from '../../src/lib/catalogueCache';

const catalogue = (version: number) => ({ version }) as IMenuCatalogue;

const builds = (version: number, expiresAt: number | null = null) =>
  vi.fn(async (): Promise<IBuiltCatalogue> => ({
    catalogue: catalogue(version),
    expiresAt,
  }));

beforeEach(() => {
  clearCatalogueCache();
});

describe('the catalogue cache', () => {
  it('builds once for many devices that ask at the same moment', async () => {
    const build = builds(1);

    await Promise.all(
      Array.from({ length: 60 }, () => readCachedCatalogue('a', 'k', build)),
    );
    await readCachedCatalogue('a', 'k', build);

    expect(build).toHaveBeenCalledTimes(1);
  });

  it('keeps each branch and each order type and language apart', async () => {
    const build = builds(1);

    await readCachedCatalogue('a', 'table:en', build);
    await readCachedCatalogue('a', 'parcel:en', build);
    await readCachedCatalogue('b', 'table:en', build);
    clearCatalogueCache('a');
    await readCachedCatalogue('b', 'table:en', build);
    await readCachedCatalogue('a', 'table:en', build);

    expect(build).toHaveBeenCalledTimes(4);
  });

  it('never keeps a copy that a change overtook while it was built', async () => {
    let finish: (built: IBuiltCatalogue) => void = () => {};
    const slow = readCachedCatalogue(
      'a',
      'k',
      () => new Promise((resolve) => (finish = resolve)),
    );

    clearCatalogueCache('a');
    finish({ catalogue: catalogue(1), expiresAt: null });
    await slow;

    expect(await readCachedCatalogue('a', 'k', builds(2))).toEqual(
      catalogue(2),
    );
  });

  it('builds again once a sold-out dish is due back', async () => {
    await readCachedCatalogue('a', 'k', builds(1, 1000), 0);

    expect(await readCachedCatalogue('a', 'k', builds(2), 999)).toEqual(
      catalogue(1),
    );
    expect(await readCachedCatalogue('a', 'k', builds(3), 1000)).toEqual(
      catalogue(3),
    );
  });

  it('does not keep a build that failed', async () => {
    await expect(
      readCachedCatalogue('a', 'k', async () => {
        throw new Error('no database');
      }),
    ).rejects.toThrow('no database');

    expect(await readCachedCatalogue('a', 'k', builds(2))).toEqual(
      catalogue(2),
    );
  });
});
