import { describe, expect, it } from 'vitest';

import { buildErrorBody, ERROR_CODES } from '../src/errors';
import { LIVE_EVENT_TYPES } from '../src/events';
import { en } from '../src/i18n/en';

describe('live events', () => {
  it('has no repeated names and each is noun.verb_in_snake', () => {
    expect(new Set(LIVE_EVENT_TYPES).size).toBe(LIVE_EVENT_TYPES.length);

    for (const type of LIVE_EVENT_TYPES) {
      expect(type).toMatch(/^[a-z]+\.[a-z_]+$/);
    }
  });
});

describe('error codes', () => {
  it('every code has an English message', () => {
    for (const code of ERROR_CODES) {
      expect(en).toHaveProperty(`errors.${code}`);
    }
  });

  it('builds the shared error body', () => {
    expect(buildErrorBody('request.not_found', 'Missing')).toEqual({
      error: { code: 'request.not_found', message: 'Missing' },
    });
  });
});
