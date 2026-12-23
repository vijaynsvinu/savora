import type { Request } from 'express';

import { AppError } from './AppError';

export const RATE_WINDOW_MS = 15 * 60_000;

// When the list of keys grows past this, windows that have ended are dropped, at most once a minute
const PRUNE_ABOVE = 5_000;
const PRUNE_EVERY_MS = 60_000;

interface IWindow {
  count: number;
  startedAt: number;
}

interface IRelease {
  limit: TryLimit;
  key: string;
  startedAt: number;
}

/**
 * Counts wrong tries per key (an address, a username) in a fixed window that starts at the first
 * counted try. Kept in memory: a restart empties it, and only someone who can restart the server
 * could use that. Everything here runs without waiting, so tries arriving together each claim
 * their own try before any answer is checked.
 */
export class TryLimit {
  private readonly windows = new Map<string, IWindow>();
  private lastPrunedAt = 0;

  constructor(
    readonly maxTries: number,
    private readonly now: () => number,
    private readonly windowMs: number = RATE_WINDOW_MS,
  ) {}

  /** The window of a key, or null when it has none or it has ended. */
  private getOpenWindow(key: string): IWindow | null {
    const found = this.windows.get(key);

    if (!found) return null;

    if (this.now() - found.startedAt >= this.windowMs) {
      this.windows.delete(key);

      return null;
    }

    return found;
  }

  /** Minutes until the key may try again, or null when it still has tries left. */
  getMinutesLeft(key: string): number | null {
    const found = this.getOpenWindow(key);

    if (!found || found.count < this.maxTries) return null;

    const left = found.startedAt + this.windowMs - this.now();

    return Math.max(1, Math.ceil(left / 60_000));
  }

  /** Uses up one try. Returns what gives it back. */
  claim(key: string): IRelease {
    this.prune();

    const found = this.getOpenWindow(key);

    if (found) {
      found.count += 1;

      return { limit: this, key, startedAt: found.startedAt };
    }

    const startedAt = this.now();

    this.windows.set(key, { count: 1, startedAt });

    return { limit: this, key, startedAt };
  }

  /** Gives back one try, but only inside the window it was claimed in. */
  giveBack(key: string, startedAt: number): void {
    const found = this.windows.get(key);

    if (!found || found.startedAt !== startedAt || found.count === 0) return;

    found.count -= 1;
  }

  private prune(): void {
    if (this.windows.size <= PRUNE_ABOVE) return;
    if (this.now() - this.lastPrunedAt < PRUNE_EVERY_MS) return;

    this.lastPrunedAt = this.now();

    for (const key of [...this.windows.keys()]) this.getOpenWindow(key);
  }
}

/** The address a request came from, as the server sees it (see TRUST_PROXY). */
export function getClientAddress(req: Request): string {
  return req.ip ?? 'unknown';
}

export interface IRateLimits {
  /** Wrong passwords, per address. */
  passwordByAddress: TryLimit;
  /** Wrong passwords, per username typed (real or not). */
  passwordByName: TryLimit;
  /** Wrong pairing codes, per address. */
  joinByAddress: TryLimit;
  /** Wrong setup codes, per address. */
  setupByAddress: TryLimit;
}

/** One set of limits for one server. The clock is only passed in by tests. */
export function createRateLimits(now: () => number = Date.now): IRateLimits {
  return {
    passwordByAddress: new TryLimit(10, now),
    passwordByName: new TryLimit(5, now),
    joinByAddress: new TryLimit(10, now),
    setupByAddress: new TryLimit(10, now),
  };
}

function throwTooMany(minutes: number): never {
  throw new AppError(
    429,
    'rate.too_many_tries',
    `Too many tries. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
    // The screens fill the {minutes} in their own translation of the code
    { minutes },
  );
}

/**
 * Counts one try on every limit, refuses with 429 when any of them is full (and counts nothing
 * then), and returns what gives the tries back. Used by the setup code check, which has no single
 * place to run the answer in.
 */
export function claimTries(
  entries: ReadonlyArray<readonly [TryLimit, string]>,
): () => void {
  for (const [limit, key] of entries) {
    const minutes = limit.getMinutesLeft(key);

    if (minutes !== null) throwTooMany(minutes);
  }

  const releases = entries.map(([limit, key]) => limit.claim(key));

  return () => {
    for (const release of releases) {
      release.limit.giveBack(release.key, release.startedAt);
    }
  };
}

/**
 * Runs `work` with one try claimed on every limit. A right answer gives the tries back; anything
 * that throws keeps them, so a wrong answer, a refused body and a crash all count.
 */
export async function runWithTries<T>(
  entries: ReadonlyArray<readonly [TryLimit, string]>,
  work: () => Promise<T>,
): Promise<T> {
  const giveBack = claimTries(entries);
  const result = await work();

  giveBack();

  return result;
}
