import { describe, expect, it } from 'vitest';

import { newId } from '../src/ids';
import { ALWAYS_SERVED } from '../src/servingTimes';
import {
  MAX_VARIANTS_PER_ITEM,
  MENU_LANGUAGES,
  checkAddonPicks,
  catalogueQuerySchema,
  reorderCategoriesBodySchema,
  saveAddonGroupBodySchema,
  saveCategoryBodySchema,
  saveItemPricingBodySchema,
  saveMenuItemBodySchema,
  setAvailabilityBodySchema,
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
  serving: ALWAYS_SERVED,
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

describe('saveAddonGroupBodySchema', () => {
  const addon = (name: string) => ({ id: newId(), name, pricePaise: 2000 });
  const group = (overrides: Record<string, unknown> = {}) => ({
    id: newId(),
    name: 'Extras',
    minPick: 0,
    maxPick: 2,
    addons: [addon('Raita'), addon('Papad')],
    ...overrides,
  });

  it('reads a group, and refuses rules that cannot be met', () => {
    expect(saveAddonGroupBodySchema.safeParse(group()).success).toBe(true);
    expect(
      saveAddonGroupBodySchema.safeParse(group({ minPick: 2, maxPick: 1 }))
        .success,
    ).toBe(false);
    // Needs 3 picks from 2 add-ons
    expect(
      saveAddonGroupBodySchema.safeParse(group({ minPick: 3, maxPick: 3 }))
        .success,
    ).toBe(false);
    expect(
      saveAddonGroupBodySchema.safeParse(group({ addons: [] })).success,
    ).toBe(false);
  });

  it('refuses two add-ons with one name or one id', () => {
    const one = addon('Raita');

    expect(
      saveAddonGroupBodySchema.safeParse(
        group({ addons: [one, { ...addon('RAITA ') }] }),
      ).success,
    ).toBe(false);
    expect(
      saveAddonGroupBodySchema.safeParse(
        group({ addons: [one, { ...addon('Other'), id: one.id }] }),
      ).success,
    ).toBe(false);
  });
});

describe('saveItemPricingBodySchema', () => {
  const price = {
    variantId: newId(),
    branchId: null,
    orderType: 'parcel',
    pricePaise: 9000,
  };
  const body = (overrides: Record<string, unknown> = {}) => ({
    addonGroupIds: [],
    overrides: [price],
    hiddenInBranchIds: [],
    ...overrides,
  });

  it('reads a price for a branch, an order type or both', () => {
    expect(saveItemPricingBodySchema.safeParse(body()).success).toBe(true);
    expect(
      saveItemPricingBodySchema.safeParse(
        body({ overrides: [{ ...price, branchId: newId(), orderType: null }] }),
      ).success,
    ).toBe(true);
  });

  it('refuses a price for neither, a repeated price and a repeated group or branch', () => {
    const id = newId();

    expect(
      saveItemPricingBodySchema.safeParse(
        body({ overrides: [{ ...price, orderType: null }] }),
      ).success,
    ).toBe(false);
    expect(
      saveItemPricingBodySchema.safeParse(
        body({ overrides: [price, { ...price, pricePaise: 1 }] }),
      ).success,
    ).toBe(false);
    expect(
      saveItemPricingBodySchema.safeParse(body({ addonGroupIds: [id, id] }))
        .success,
    ).toBe(false);
    expect(
      saveItemPricingBodySchema.safeParse(body({ hiddenInBranchIds: [id, id] }))
        .success,
    ).toBe(false);
  });
});

describe('checkAddonPicks', () => {
  const group = {
    minPick: 1,
    maxPick: 2,
    addons: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  };

  it('accepts picks within the fewest and the most', () => {
    expect(checkAddonPicks(group, ['a'])).toBeNull();
    expect(checkAddonPicks(group, ['a', 'c'])).toBeNull();
    // The same add-on twice counts twice
    expect(checkAddonPicks(group, ['b', 'b'])).toBeNull();
  });

  it('refuses too few, too many, and an add-on from another group', () => {
    expect(checkAddonPicks(group, [])).toBe('too_few');
    expect(checkAddonPicks(group, ['a', 'b', 'c'])).toBe('too_many');
    expect(checkAddonPicks(group, ['a', 'x'])).toBe('unknown_addon');
  });

  it('lets a group with no minimum be left alone', () => {
    expect(checkAddonPicks({ ...group, minPick: 0 }, [])).toBeNull();
  });
});

describe('setAvailabilityBodySchema', () => {
  it('takes off with a time choice, off with none, and on with none', () => {
    expect(
      setAvailabilityBodySchema.safeParse({
        isAvailable: false,
        until: 'one_hour',
      }).success,
    ).toBe(true);
    expect(
      setAvailabilityBodySchema.safeParse({ isAvailable: false }).success,
    ).toBe(true);
    expect(
      setAvailabilityBodySchema.safeParse({ isAvailable: true }).success,
    ).toBe(true);
  });

  it('refuses an unknown time choice and a time choice for turning on', () => {
    expect(
      setAvailabilityBodySchema.safeParse({
        isAvailable: false,
        until: 'tomorrow',
      }).success,
    ).toBe(false);
    expect(
      setAvailabilityBodySchema.safeParse({
        isAvailable: true,
        until: 'end_of_day',
      }).success,
    ).toBe(false);
    expect(setAvailabilityBodySchema.safeParse({}).success).toBe(false);
  });
});
