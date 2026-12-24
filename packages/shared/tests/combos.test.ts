import { describe, expect, it } from 'vitest';

import {
  calculateComboPrices,
  calculateComboUnitPrice,
  checkComboPicks,
  resolveComboAvailability,
  saveComboBodySchema,
} from '../src/combos';
import { newId } from '../src/ids';
import { ALWAYS_SERVED } from '../src/servingTimes';

const on = { isAvailable: true, unavailableUntil: null };
const offForNow = { isAvailable: false, unavailableUntil: null };
const offUntil = (time: string) => ({
  isAvailable: false,
  unavailableUntil: time,
});

// South Indian Breakfast from docs/rules/sample-restaurant.md: ₹120, a drink, Lassi +₹30
const drinks = {
  minPick: 1,
  maxPick: 1,
  options: [
    { id: 'coffee', pricePaise: 3000, extraPricePaise: 0 },
    { id: 'lassi', pricePaise: 7000, extraPricePaise: 3000 },
  ],
};
const extras = {
  minPick: 0,
  maxPick: 2,
  options: [
    { id: 'sweet', pricePaise: 5000, extraPricePaise: 2000 },
    { id: 'curd', pricePaise: 2000, extraPricePaise: 1000 },
  ],
};

describe('BE-09 combo unit price', () => {
  it('is the combo price plus the extra charge of each picked option', () => {
    expect(calculateComboUnitPrice(12000, [drinks], ['lassi'])).toBe(15000);
    expect(calculateComboUnitPrice(12000, [drinks], ['coffee'])).toBe(12000);
    expect(
      calculateComboUnitPrice(12000, [drinks, extras], ['lassi', 'curd']),
    ).toBe(16000);
  });
});

describe('calculateComboPrices', () => {
  it('adds the parts and the first option of each group, and works out the saving', () => {
    expect(
      calculateComboPrices({
        pricePaise: 12000,
        fixedParts: [
          { pricePaise: 4000, quantity: 2 },
          { pricePaise: 5000, quantity: 1 },
        ],
        choiceGroups: [drinks],
      }),
    ).toEqual({ separatePricePaise: 16000, savingPaise: 4000 });
  });

  it('counts the extra charge of the first option against the saving', () => {
    expect(
      calculateComboPrices({
        pricePaise: 12000,
        fixedParts: [{ pricePaise: 10000, quantity: 1 }],
        choiceGroups: [extras],
      }),
    ).toEqual({ separatePricePaise: 15000, savingPaise: 1000 });
  });

  it('gives a saving below zero when the combo costs more', () => {
    expect(
      calculateComboPrices({
        pricePaise: 20000,
        fixedParts: [{ pricePaise: 10000, quantity: 1 }],
        choiceGroups: [],
      }),
    ).toEqual({ separatePricePaise: 10000, savingPaise: -10000 });
  });
});

describe('checkComboPicks', () => {
  it('accepts picks inside every group, and none where the fewest is 0', () => {
    expect(checkComboPicks([drinks, extras], ['coffee'])).toBeNull();
    expect(
      checkComboPicks([drinks, extras], ['coffee', 'sweet', 'curd']),
    ).toBeNull();
  });

  it('refuses too few, too many, a repeat and an option of another combo', () => {
    expect(checkComboPicks([drinks], [])).toBe('too_few');
    expect(checkComboPicks([drinks], ['coffee', 'lassi'])).toBe('too_many');
    expect(checkComboPicks([extras], ['curd', 'curd'])).toBe('repeated_option');
    expect(checkComboPicks([drinks], ['sweet'])).toBe('unknown_option');
  });
});

describe('resolveComboAvailability', () => {
  const combo = {
    fixedParts: [on, on],
    choiceGroups: [{ minPick: 1, options: [on, on] }],
  };

  it('is on when its own switch, its parts and enough options are on', () => {
    expect(resolveComboAvailability(on, combo)).toEqual(on);
  });

  it('is off when a fixed part is off, and back when the last one is', () => {
    expect(
      resolveComboAvailability(on, {
        ...combo,
        fixedParts: [
          offUntil('2026-12-24T10:00:00.000Z'),
          offUntil('2026-12-24T12:00:00.000Z'),
        ],
      }),
    ).toEqual(offUntil('2026-12-24T12:00:00.000Z'));
    expect(
      resolveComboAvailability(on, {
        ...combo,
        fixedParts: [offForNow, offUntil('2026-12-24T12:00:00.000Z')],
      }),
    ).toEqual(offForNow);
  });

  it('stays on while a group has enough options, and is off when it has not', () => {
    expect(
      resolveComboAvailability(on, {
        ...combo,
        choiceGroups: [{ minPick: 1, options: [offForNow, on] }],
      }),
    ).toEqual(on);
    expect(
      resolveComboAvailability(on, {
        ...combo,
        choiceGroups: [
          {
            minPick: 2,
            options: [on, offForNow, offUntil('2026-12-24T12:00:00.000Z')],
          },
        ],
      }),
    ).toEqual(offUntil('2026-12-24T12:00:00.000Z'));
  });

  it('ignores a group nobody has to pick from, and follows its own switch', () => {
    expect(
      resolveComboAvailability(on, {
        fixedParts: [],
        choiceGroups: [{ minPick: 0, options: [offForNow] }],
      }),
    ).toEqual(on);
    expect(resolveComboAvailability(offForNow, combo)).toEqual(offForNow);
  });
});

describe('saveComboBodySchema', () => {
  const option = () => ({
    id: newId(),
    variantId: newId(),
    extraPricePaise: 0,
  });
  const group = (over: Record<string, unknown> = {}) => ({
    id: newId(),
    name: 'Choose a drink',
    minPick: 1,
    maxPick: 1,
    options: [option()],
    ...over,
  });
  const body = (over: Record<string, unknown> = {}) => ({
    id: newId(),
    name: 'Meal',
    code: 'ml1',
    categoryId: newId(),
    pricePaise: 12000,
    taxRateId: newId(),
    isOnSale: true,
    serving: ALWAYS_SERVED,
    fixedParts: [{ variantId: newId(), quantity: 1 }],
    choiceGroups: [group()],
    translations: [],
    ...over,
  });
  const accepts = (value: unknown) =>
    saveComboBodySchema.safeParse(value).success;

  it('accepts parts only, groups only, and both, and puts the code in capitals', () => {
    expect(accepts(body({ choiceGroups: [] }))).toBe(true);
    expect(accepts(body({ fixedParts: [] }))).toBe(true);
    expect(saveComboBodySchema.parse(body()).code).toBe('ML1');
  });

  it('refuses an empty combo, and a group a guest could never finish', () => {
    expect(accepts(body({ fixedParts: [], choiceGroups: [] }))).toBe(false);
    // Nothing has to be picked, so the price would buy nothing
    expect(
      accepts(body({ fixedParts: [], choiceGroups: [group({ minPick: 0 })] })),
    ).toBe(false);
    expect(
      accepts(body({ choiceGroups: [group({ minPick: 2, maxPick: 2 })] })),
    ).toBe(false);
    expect(
      accepts(body({ choiceGroups: [group({ minPick: 1, maxPick: 0 })] })),
    ).toBe(false);
    expect(accepts(body({ choiceGroups: [group({ options: [] })] }))).toBe(
      false,
    );
  });

  it('refuses the same dish twice and a repeated id', () => {
    const variantId = newId();
    const twice = group();

    expect(
      accepts(
        body({
          fixedParts: [
            { variantId, quantity: 1 },
            { variantId, quantity: 2 },
          ],
        }),
      ),
    ).toBe(false);
    expect(
      accepts(
        body({
          choiceGroups: [
            group({
              options: [
                { id: newId(), variantId, extraPricePaise: 0 },
                { id: newId(), variantId, extraPricePaise: 100 },
              ],
            }),
          ],
        }),
      ),
    ).toBe(false);
    expect(accepts(body({ choiceGroups: [twice, twice] }))).toBe(false);
  });
});
