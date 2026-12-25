import type { IMenuCatalogue } from '@savora/shared';

// The billing catalogue, built once and kept in memory (decision 131), so 60 devices reloading after
// a menu change cost one build. It lives in `lib` so that saving a live event can drop it.

export interface IBuiltCatalogue {
  catalogue: IMenuCatalogue;
  /** When the first sold-out dish comes back, after which this copy is out of date. */
  expiresAt: number | null;
}

interface IEntry {
  build: Promise<IBuiltCatalogue>;
  expiresAt: number | null;
}

/** Branch id, then order type and language. */
const branches = new Map<string, Map<string, IEntry>>();

/**
 * The kept copy, or a new one from `build`. Devices that ask while it is being built share that
 * build. A change that lands during a build drops the entry, so a later request never gets it.
 */
export async function readCachedCatalogue(
  branchId: string,
  key: string,
  build: () => Promise<IBuiltCatalogue>,
  now: number = Date.now(),
): Promise<IMenuCatalogue> {
  const entries = branches.get(branchId) ?? new Map<string, IEntry>();

  branches.set(branchId, entries);

  const found = entries.get(key);

  if (found && (found.expiresAt === null || now < found.expiresAt)) {
    return (await found.build).catalogue;
  }

  const entry: IEntry = { build: build(), expiresAt: null };

  entries.set(key, entry);

  try {
    const built = await entry.build;

    entry.expiresAt = built.expiresAt;

    return built.catalogue;
  } catch (error) {
    // A failed build must not be served again
    if (entries.get(key) === entry) entries.delete(key);

    throw error;
  }
}

/** Forgets the copies of one branch, or of every branch. */
export function clearCatalogueCache(branchId?: string): void {
  if (branchId) branches.delete(branchId);
  else branches.clear();
}
