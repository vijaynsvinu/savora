import { EventEmitter } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/lib/logger';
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

    const logged = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const stray = new Error('stray');

    expect(() => target.emit('unhandledRejection', stray)).not.toThrow();
    expect(logged).toHaveBeenCalledWith(expect.any(String), stray);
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

describe('installProcessGuards when the log fails', () => {
  it('still stops the server after an uncaught exception', () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {
      throw new Error('console closed');
    });

    const { target, shutdown } = setup();

    expect(() => target.emit('uncaughtException', new Error('x'))).toThrow(
      'console closed',
    );
    expect(shutdown).toHaveBeenCalledExactlyOnceWith(1);
  });
});
