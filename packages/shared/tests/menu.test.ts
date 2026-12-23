import { describe, expect, it } from 'vitest';

import { newId } from '../src/ids';
import {
  MAX_VARIANTS_PER_ITEM,
  MENU_LANGUAGES,
  catalogueQuerySchema,
  reorderCategoriesBodySchema,
  saveCategoryBodySchema,
  saveMenuItemBodySchema,
} from '../src/menu';

const variant = (name: string, isDefault: boolean) => ({
  id: newId(),
  name,
  pricePaise: 5000,
  isDefault,
});

const item = (overrides: Record<string, unknown> = {}) => ({
  id: newId(),
  categoryId: newId(),
  code: 'idl',
  name: 'Idli',
  description: null,
  foodType: 'veg',
  taxRateId: newId(),
  stationId: newId(),
  variants: [variant('Regular', true)],
  translations: [],
  ...overrides,
});

describe('menu languages', () => {
  it('lists nine languages, English first, with no repeats', () => {
    expect(MENU_LANGUAGES).toHaveLength(9);
    expect(MENU_LANGUAGES[0]).toBe('en');
    expect(new Set(MENU_LANGUAGES).size).toBe(9);
  });
});

describe('saveMenuItemBodySchema', () => {
  it('keeps the short code in capitals', () => {
    expect(saveMenuItemBodySchema.parse(item()).code).toBe('IDL');
    expect(saveMenuItemBodySchema.parse(item({ code: ' dos ' })).code).toBe(
      'DOS',
    );
  });

  it('wants at least one size, and at most the limit', () => {
    const many = Array.from({ length: MAX_VARIANTS_PER_ITEM + 1 }, (_, i) =>
      variant(`Size ${i}`, i === 0),
    );

    expect(
      saveMenuItemBodySchema.safeParse(item({ variants: [] })).success,
    ).toBe(false);
    expect(
      saveMenuItemBodySchema.safeParse(item({ variants: many })).success,
    ).toBe(false);
  });

  it('wants exactly one size shown first', () => {
    const none = [variant('A', false), variant('B', false)];
    const two = [variant('A', true), variant('B', true)];

    expect(
      saveMenuItemBodySchema.safeParse(item({ variants: none })).success,
    ).toBe(false);
    expect(
      saveMenuItemBodySchema.safeParse(item({ variants: two })).success,
    ).toBe(false);
  });

  it('refuses repeated size names (any letter case), repeated size ids and negative prices', () => {
    const sameName = [variant('Large', true), variant(' large ', false)];
    const first = variant('A', true);
    const sameId = [first, { ...variant('B', false), id: first.id }];
    const negative = [{ ...variant('A', true), pricePaise: -1 }];

    for (const variants of [sameName, sameId, negative]) {
      expect(saveMenuItemBodySchema.safeParse(item({ variants })).success).toBe(
        false,
      );
    }
  });

  it('refuses an unknown food type, language or field, and a repeated translation', () => {
    const t = { language: 'kn', field: 'name', value: 'ಇಡ್ಲಿ' };

    expect(
      saveMenuItemBodySchema.safeParse(item({ foodType: 'vegan' })).success,
    ).toBe(false);
    expect(
      saveMenuItemBodySchema.safeParse(
        item({ translations: [{ ...t, language: 'xx' }] }),
      ).success,
    ).toBe(false);
    expect(
      saveMenuItemBodySchema.safeParse(
        item({ translations: [{ ...t, field: 'price' }] }),
      ).success,
    ).toBe(false);
    expect(
      saveMenuItemBodySchema.safeParse(item({ translations: [t, t] })).success,
    ).toBe(false);
    expect(
      saveMenuItemBodySchema.safeParse(item({ translations: [t] })).success,
    ).toBe(true);
  });
});

describe('the other menu bodies', () => {
  it('reads a category, with a colour or none', () => {
    const base = {
      id: newId(),
      parentId: null,
      name: 'Tiffin',
      translations: [],
    };

    expect(
      saveCategoryBodySchema.safeParse({ ...base, colour: null }).success,
    ).toBe(true);
    expect(
      saveCategoryBodySchema.safeParse({ ...base, colour: '#1F7A4D' }).success,
    ).toBe(true);
    expect(
      saveCategoryBodySchema.safeParse({ ...base, name: '', colour: null })
        .success,
    ).toBe(false);
  });

  it('refuses a reorder that names a category twice', () => {
    const id = newId();

    expect(
      reorderCategoriesBodySchema.safeParse({ parentId: null, ids: [id, id] })
        .success,
    ).toBe(false);
    expect(
      reorderCategoriesBodySchema.safeParse({
        parentId: null,
        ids: [id, newId()],
      }).success,
    ).toBe(true);
  });

  it('defaults the catalogue to table orders in English', () => {
    expect(catalogueQuerySchema.parse({})).toEqual({
      orderType: 'table',
      lang: 'en',
    });
    expect(catalogueQuerySchema.safeParse({ lang: 'xx' }).success).toBe(false);
  });
});
