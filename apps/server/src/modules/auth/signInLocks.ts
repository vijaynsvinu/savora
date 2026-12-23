import {
  DEVICE_PIN_LOCK_MINUTES,
  DEVICE_PIN_WINDOW_MINUTES,
  MAX_WRONG_PINS,
  MAX_WRONG_PINS_PER_DEVICE,
  PIN_LOCK_MINUTES,
  type TErrorCode,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';

interface ILockRule {
  maxTries: number;
  lockMinutes: number;
  /**
   * Whether a try over the limit sets the lock itself. A name does, so a count left full by a request
   * that crashed half way still ends after 5 minutes. A device does not, so right PINs still being
   * checked never lock the whole PIN pad; its 15 minute window empties a stuck count by itself.
   */
  locksWhenOverLimit: boolean;
  code: TErrorCode;
  describe: (minutes: string) => string;
}

/**
 * A wrong-try counter with a lock, kept on one row: a person (their name) or a device (its PIN pad).
 * Every write is a single conditional update, so tries arriving at the same moment count correctly.
 */
export interface ITryCounter {
  rule: ILockRule;
  readLockedUntil: () => Promise<Date | null>;
  /** The lock has ended: start counting from zero again. */
  restartAfterLock: (now: Date) => Promise<void>;
  /** Adds one try and returns the new count. */
  addTry: (now: Date) => Promise<number>;
  /** Only the first one in sets the time, so tries arriving together do not push it later. */
  lockUntil: (until: Date) => Promise<void>;
  /** Gives back one try that was claimed but never ended in a wrong answer. */
  releaseTry: () => Promise<void>;
}

/** A name counts wrong tries in a row: a right answer clears them. */
export interface IStaffTryCounter extends ITryCounter {
  /** A right answer clears the tries, but never a lock that was set while it was being checked. */
  clearTries: () => Promise<void>;
}

const NAME_LOCK: ILockRule = {
  maxTries: MAX_WRONG_PINS,
  lockMinutes: PIN_LOCK_MINUTES,
  locksWhenOverLimit: true,
  code: 'auth.pin_locked',
  describe: (minutes) => `Too many wrong tries. Try again in ${minutes}.`,
};

const DEVICE_LOCK: ILockRule = {
  maxTries: MAX_WRONG_PINS_PER_DEVICE,
  lockMinutes: DEVICE_PIN_LOCK_MINUTES,
  locksWhenOverLimit: false,
  code: 'auth.device_pin_locked',
  describe: (minutes) =>
    `Too many wrong PINs on this device. Try again in ${minutes}.`,
};

export function staffTryCounter(db: TDb, staffId: string): IStaffTryCounter {
  return {
    rule: NAME_LOCK,
    readLockedUntil: async () => {
      const row = await db.staff.findUniqueOrThrow({
        where: { id: staffId },
        select: { pinLockedUntil: true },
      });

      return row.pinLockedUntil;
    },
    restartAfterLock: async (now) => {
      await db.staff.updateMany({
        where: { id: staffId, pinLockedUntil: { lte: now } },
        data: { failedPinCount: 0, pinLockedUntil: null },
      });
    },
    addTry: async () => {
      const row = await db.staff.update({
        where: { id: staffId },
        data: { failedPinCount: { increment: 1 } },
        select: { failedPinCount: true },
      });

      return row.failedPinCount;
    },
    lockUntil: async (until) => {
      await db.staff.updateMany({
        where: { id: staffId, pinLockedUntil: null },
        data: { pinLockedUntil: until },
      });
    },
    releaseTry: async () => {
      await db.staff.updateMany({
        where: { id: staffId, pinLockedUntil: null, failedPinCount: { gt: 0 } },
        data: { failedPinCount: { decrement: 1 } },
      });
    },
    clearTries: async () => {
      await db.staff.updateMany({
        where: { id: staffId, pinLockedUntil: null },
        data: { failedPinCount: 0 },
      });
    },
  };
}

/**
 * A device counts wrong PINs in a 15 minute window that starts at the first try, and a right PIN only
 * gives back its own try. If a right PIN cleared the count, a person could reset it with their own
 * PIN between guesses.
 */
export function deviceTryCounter(db: TDb, deviceId: string): ITryCounter {
  // The window this request's try was counted in, so giving it back never touches a newer window
  let claimedWindow: Date | null = null;

  return {
    rule: DEVICE_LOCK,
    readLockedUntil: async () => {
      const row = await db.device.findUniqueOrThrow({
        where: { id: deviceId },
        select: { pinLockedUntil: true },
      });

      return row.pinLockedUntil;
    },
    restartAfterLock: async (now) => {
      await db.device.updateMany({
        where: { id: deviceId, pinLockedUntil: { lte: now } },
        data: { failedPinCount: 0, pinTriesSince: null, pinLockedUntil: null },
      });
    },
    addTry: async (now) => {
      const windowStart = new Date(
        now.getTime() - DEVICE_PIN_WINDOW_MINUTES * 60_000,
      );

      // A window that has ended starts again from zero. Only the first one in resets it.
      await db.device.updateMany({
        where: {
          id: deviceId,
          pinLockedUntil: null,
          OR: [
            { pinTriesSince: null },
            { pinTriesSince: { lte: windowStart } },
          ],
        },
        data: { failedPinCount: 0, pinTriesSince: now },
      });

      const row = await db.device.update({
        where: { id: deviceId },
        data: { failedPinCount: { increment: 1 } },
        select: { failedPinCount: true, pinTriesSince: true },
      });

      claimedWindow = row.pinTriesSince;

      return row.failedPinCount;
    },
    lockUntil: async (until) => {
      await db.device.updateMany({
        where: { id: deviceId, pinLockedUntil: null },
        data: { pinLockedUntil: until },
      });
    },
    releaseTry: async () => {
      if (!claimedWindow) return;

      await db.device.updateMany({
        where: {
          id: deviceId,
          pinLockedUntil: null,
          pinTriesSince: claimedWindow,
          failedPinCount: { gt: 0 },
        },
        data: { failedPinCount: { decrement: 1 } },
      });
    },
  };
}

function getMinutesLeft(lockedUntil: Date, now: Date): number {
  return Math.max(
    1,
    Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000),
  );
}

/** Answers 429 with the minutes left, which the screens fill into their own translation of the code. */
export function throwLocked(
  rule: ILockRule,
  lockedUntil: Date,
  now: Date,
): never {
  const minutes = getMinutesLeft(lockedUntil, now);

  throw new AppError(
    429,
    rule.code,
    rule.describe(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`),
    { minutes },
  );
}

export function isLocked(lockedUntil: Date | null, now: Date): boolean {
  return lockedUntil !== null && lockedUntil > now;
}

/** Sets the lock if this wrong try was the last one allowed, and returns when the lock ends. */
export async function recordWrongTry(
  counter: ITryCounter,
  tryNumber: number,
  now: Date,
): Promise<Date | null> {
  if (tryNumber < counter.rule.maxTries) return null;

  const lockedUntil = new Date(
    now.getTime() + counter.rule.lockMinutes * 60_000,
  );

  await counter.lockUntil(lockedUntil);

  return (await counter.readLockedUntil()) ?? lockedUntil;
}

/**
 * Uses up one try BEFORE the PIN or password is checked, in one step that cannot be split. So a
 * hundred guesses sent at the same moment get only as many real checks as the rule allows, and the
 * rest are refused as locked. For a name, a try over the limit sets the lock; for a device it only
 * gives its try back, and only a wrong answer locks (`recordWrongTry`). Returns which try this is.
 */
export async function claimTry(
  counter: ITryCounter,
  lockedUntil: Date | null,
  now: Date,
): Promise<number> {
  if (lockedUntil && isLocked(lockedUntil, now)) {
    throwLocked(counter.rule, lockedUntil, now);
  }

  if (lockedUntil) await counter.restartAfterLock(now);

  const tryNumber = await counter.addTry(now);

  if (tryNumber > counter.rule.maxTries) {
    const lockFrom = new Date(
      now.getTime() + counter.rule.lockMinutes * 60_000,
    );

    if (counter.rule.locksWhenOverLimit) {
      await counter.lockUntil(lockFrom);
    } else {
      // The tries still being checked will set the lock if they are wrong
      await counter.releaseTry();
    }

    // A device refused with no lock saved yet: the tries being checked decide in a moment
    const soon = new Date(now.getTime() + 60_000);

    throwLocked(counter.rule, (await counter.readLockedUntil()) ?? soon, now);
  }

  return tryNumber;
}
