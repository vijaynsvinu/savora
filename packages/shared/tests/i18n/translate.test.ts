import { describe, expect, it } from 'vitest';

import {
  createTranslator,
  getErrorTranslationKey,
  translate,
} from '../../src/i18n';

describe('translate', () => {
  it('gives the English text for a key', () => {
    expect(translate('en', 'common.save')).toBe('Save');
  });

  it('fills in the placeholders', () => {
    const t = createTranslator('en');

    expect(t('errors.auth.pin_locked', { minutes: 5 })).toBe(
      'Too many wrong PINs. Try again in 5 minutes.',
    );
  });

  it('leaves a placeholder alone when no value is given', () => {
    expect(translate('en', 'errors.auth.pin_locked')).toContain('{minutes}');
  });
});

describe('getErrorTranslationKey', () => {
  it('maps a known code and falls back for an unknown one', () => {
    expect(getErrorTranslationKey('auth.forbidden')).toBe(
      'errors.auth.forbidden',
    );
    expect(getErrorTranslationKey('nothing.here')).toBe(
      'errors.server.internal',
    );
  });
});
