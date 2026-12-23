import { EventEmitter } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { installProcessGuards } from '../../src/lib/processGuards';

function setup() {
  const target = new EventEmitter();
  const shutdown = vi.fn().mockResolvedValue(undefined);

  installProcessGuards({
    shutdown,
    target: target as unknown as NodeJS.Process,
  });

  return { target, shutdown };
}

describe('installProcessGuards', () => {
  it('keeps the server running after a promise nobody caught', () => {
    const { target, shutdown } = setup();

    expect(() =>
      target.emit('unhandledRejection', new Error('stray')),
    ).not.toThrow();
    expect(shutdown).not.toHaveBeenCalled();
  });

  it('copes with a rejection that carries nothing at all', () => {
    const { target, shutdown } = setup();

    expect(() => target.emit('unhandledRejection', undefined)).not.toThrow();
    expect(shutdown).not.toHaveBeenCalled();
  });

  it('stops the server cleanly with code 1 after an uncaught exception', () => {
    const { target, shutdown } = setup();

    target.emit('uncaughtException', new Error('unknown state'));

    expect(shutdown).toHaveBeenCalledExactlyOnceWith(1);
  });
});
