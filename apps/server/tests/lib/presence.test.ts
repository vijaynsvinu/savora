import type { IPresenceClient } from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPresenceSender } from '../../src/lib/presence';

const listOf = (...names: string[]): IPresenceClient[] =>
  names.map((name) => ({ id: name, name, kind: 'counter' }));

function start(readList = async (_: string) => listOf('Counter')) {
  const send = vi.fn();
  const sender = createPresenceSender({ readList, send });

  return { sender, send };
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'performance'],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the presence sender', () => {
  it('sends once, after the branch has been quiet for a second', async () => {
    const { sender, send } = start();

    for (let index = 0; index < 20; index++) sender.changed('a');

    await vi.advanceTimersByTimeAsync(999);
    expect(send).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('still sends every 5 seconds when changes keep coming', async () => {
    let round = 0;
    const { sender, send } = start(async () => listOf(`Device ${round++}`));

    for (let index = 0; index < 20; index++) {
      sender.changed('a');
      await vi.advanceTimersByTimeAsync(500);
    }

    expect(send).toHaveBeenCalledTimes(2);
  });

  it('keeps each branch apart', async () => {
    const { sender, send } = start();

    sender.changed('a');
    sender.changed('b');
    await vi.advanceTimersByTimeAsync(1000);

    expect(send.mock.calls.map(([branchId]) => branchId)).toEqual(['a', 'b']);
  });

  it('does not send the same list again', async () => {
    const { sender, send } = start();

    sender.changed('a');
    await vi.advanceTimersByTimeAsync(1000);
    sender.changed('a');
    await vi.advanceTimersByTimeAsync(1000);

    expect(send).toHaveBeenCalledTimes(1);
  });

  it('drops a slow list that a newer one has overtaken', async () => {
    const answers: ((list: IPresenceClient[]) => void)[] = [];
    const { sender, send } = start(
      () => new Promise((resolve) => answers.push(resolve)),
    );

    sender.changed('a');
    await vi.advanceTimersByTimeAsync(1000);
    sender.changed('a');
    await vi.advanceTimersByTimeAsync(1000);
    answers[1]!(listOf('New'));
    answers[0]!(listOf('Old'));
    await vi.advanceTimersByTimeAsync(0);

    expect(send).toHaveBeenCalledTimes(1);
    expect(sender.getLastList('a')).toEqual(listOf('New'));
  });

  it('sends nothing after stop, even when a read was under way', async () => {
    const answers: ((list: IPresenceClient[]) => void)[] = [];
    const { sender, send } = start(
      () => new Promise((resolve) => answers.push(resolve)),
    );

    sender.changed('a');
    await vi.advanceTimersByTimeAsync(1000);
    sender.changed('b');
    sender.stop();
    answers[0]!(listOf('Counter'));
    sender.changed('a');
    await vi.advanceTimersByTimeAsync(10_000);

    expect(send).not.toHaveBeenCalled();
    expect(answers).toHaveLength(1);
  });
});
