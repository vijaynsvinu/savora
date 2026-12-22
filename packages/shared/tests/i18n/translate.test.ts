import { describe, expect, it } from 'vitest';

import { buildErrorBody } from '../../src/errors';
import {
  createTranslator,
  en,
  getErrorTranslationKey,
  translate,
  translateApiError,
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

describe('translateApiError', () => {
  it('fills the numbers from details into the sentence', () => {
    expect(
      translateApiError(
        'en',
        buildErrorBody('auth.pin_locked', 'Locked', { minutes: 5 }),
      ),
    ).toBe('Too many wrong PINs. Try again in 5 minutes.');
  });

  it('ignores details that are not plain text or numbers, like a whole setting', () => {
    const body = buildErrorBody('setting.changed_elsewhere', 'English', {
      key: 'tax.setup',
      value: { gstScheme: 'regular' },
      version: 3,
    });

    expect(translateApiError('en', body)).toBe(
      en['errors.setting.changed_elsewhere'],
    );
  });

  it('uses the general error for a code nobody knows, and works without details', () => {
    expect(translateApiError('en', buildErrorBody('made.up', 'x'))).toBe(
      en['errors.server.internal'],
    );
    expect(translateApiError('en', buildErrorBody('auth.forbidden', 'x'))).toBe(
      en['errors.auth.forbidden'],
    );
  });
});
