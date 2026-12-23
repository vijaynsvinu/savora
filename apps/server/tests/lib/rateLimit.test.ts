import { describe, expect, it } from 'vitest';

import {
  claimTries,
  createRateLimits,
  RATE_WINDOW_MS,
  runWithTries,
  TryLimit,
} from '../../src/lib/rateLimit';

function clock(start = 1_000_000) {
  let time = start;

  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe('TryLimit', () => {
  it('allows its tries, then refuses with the minutes left, and starts again after the window', () => {
    const time = clock();
    const limit = new TryLimit(3, time.now);

    for (let i = 0; i < 3; i += 1) limit.claim('a');

    expect(limit.getMinutesLeft('a')).toBe(15);

    time.advance(10 * 60_000);

    expect(limit.getMinutesLeft('a')).toBe(5);
    expect(limit.getMinutesLeft('other')).toBeNull();

    time.advance(5 * 60_000);

    expect(limit.getMinutesLeft('a')).toBeNull();
  });

  it('says at least one minute, never zero', () => {
    const time = clock();
    const limit = new TryLimit(1, time.now);

    limit.claim('a');
    time.advance(RATE_WINDOW_MS - 1_000);

    expect(limit.getMinutesLeft('a')).toBe(1);
  });

  it('gives back only its own try, and only inside the window it was claimed in', () => {
    const time = clock();
    const limit = new TryLimit(2, time.now);
    const first = limit.claim('a');

    limit.claim('a');
    limit.giveBack(first.key, first.startedAt);

    expect(limit.getMinutesLeft('a')).toBeNull();

    // A window that has ended, and a new one that has started
    time.advance(RATE_WINDOW_MS);

    const fresh = limit.claim('a');

    limit.claim('a');
    limit.giveBack(first.key, first.startedAt);

    expect(limit.getMinutesLeft('a')).not.toBeNull();

    limit.giveBack(fresh.key, fresh.startedAt);

    expect(limit.getMinutesLeft('a')).toBeNull();
  });
});

describe('claimTries and runWithTries', () => {
  it('counts nothing on any limit when one of them is full', () => {
    const time = clock();
    const byAddress = new TryLimit(10, time.now);
    const byName = new TryLimit(1, time.now);

    claimTries([[byName, 'ravi']]);

    expect(() =>
      claimTries([
        [byAddress, '1.2.3.4'],
        [byName, 'ravi'],
      ]),
    ).toThrowError(expect.objectContaining({ statusCode: 429 }));
    // The address was not counted for the refused try
    expect(byAddress.getMinutesLeft('1.2.3.4')).toBeNull();

    for (let i = 0; i < 9; i += 1) byAddress.claim('1.2.3.4');

    expect(byAddress.getMinutesLeft('1.2.3.4')).toBeNull();
  });

  it('refuses with the shared code and the minutes in the details', () => {
    const limit = new TryLimit(1, clock().now);

    claimTries([[limit, 'a']]);

    expect(() => claimTries([[limit, 'a']])).toThrowError(
      expect.objectContaining({
        statusCode: 429,
        code: 'rate.too_many_tries',
        details: { minutes: 15 },
      }),
    );
  });

  it('keeps the try when the work throws, and gives it back when it works', async () => {
    const limit = new TryLimit(2, clock().now);
    const fails = () => Promise.reject(new Error('wrong'));

    await expect(runWithTries([[limit, 'a']], fails)).rejects.toThrow('wrong');
    await expect(runWithTries([[limit, 'a']], fails)).rejects.toThrow('wrong');

    // Two wrong tries used both, so even a right answer is refused now
    await expect(
      runWithTries([[limit, 'a']], () => Promise.resolve('right')),
    ).rejects.toMatchObject({ statusCode: 429 });

    const other = new TryLimit(1, clock().now);

    await expect(
      runWithTries([[other, 'a']], () => Promise.resolve('right')),
    ).resolves.toBe('right');
    // The right answer gave its try back, so the next one is allowed
    await expect(
      runWithTries([[other, 'a']], () => Promise.resolve('right')),
    ).resolves.toBe('right');
  });

  it('lets only as many tries as the limit be checked when they arrive together', async () => {
    const limit = new TryLimit(3, clock().now);
    let checked = 0;
    const answers = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        runWithTries([[limit, 'a']], async () => {
          checked += 1;
          await new Promise((resolve) => setTimeout(resolve, 5));

          throw new Error('wrong');
        }),
      ),
    );

    expect(checked).toBe(3);
    expect(
      answers.filter(
        (a) => a.status === 'rejected' && a.reason.statusCode === 429,
      ),
    ).toHaveLength(17);
  });
});

describe('createRateLimits', () => {
  it('has the limits the spec names', () => {
    const limits = createRateLimits();

    expect(limits.passwordByAddress.maxTries).toBe(10);
    expect(limits.passwordByName.maxTries).toBe(5);
    expect(limits.joinByAddress.maxTries).toBe(10);
    expect(limits.setupByAddress.maxTries).toBe(10);
  });
});
