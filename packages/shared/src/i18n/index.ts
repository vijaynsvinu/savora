import { en, type TTranslationKey } from './en';

export { en, type TTranslationKey };

/** Only English for now. Each new language adds its code here and a file with the same keys. */
export const LANGUAGES = ['en'] as const;
export type TLanguage = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: TLanguage = 'en';

export type TTranslationParams = Record<string, string | number>;

const dictionaries: Record<
  TLanguage,
  Partial<Record<TTranslationKey, string>>
> = { en };

/** Translates a key. A key a language does not have yet shows the English text. */
export function translate(
  language: TLanguage,
  key: TTranslationKey,
  params?: TTranslationParams,
): string {
  const text = dictionaries[language][key] ?? en[key];

  if (!params) return text;

  return text.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];

    return value === undefined ? match : String(value);
  });
}

/** The `t` function the screens use: `const t = createTranslator('en'); t('common.save')`. */
export function createTranslator(language: TLanguage) {
  return (key: TTranslationKey, params?: TTranslationParams): string =>
    translate(language, key, params);
}

/** The key for a server error code, falling back to the general error. */
export function getErrorTranslationKey(code: string): TTranslationKey {
  const key = `errors.${code}`;

  return key in en ? (key as TTranslationKey) : 'errors.server.internal';
}
