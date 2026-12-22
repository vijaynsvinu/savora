import { describe, expect, it } from 'vitest';

import {
  formatQuantity,
  parseQuantityToThousandths,
} from '../../src/money/quantity';

describe('parseQuantityToThousandths', () => {
  it('reads up to three decimals', () => {
    expect(parseQuantityToThousandths('2')).toBe(2000);
    expect(parseQuantityToThousandths('2.5')).toBe(2500);
    expect(parseQuantityToThousandths('0.125')).toBe(125);
  });

  it('gives null for more than three decimals or a bad value', () => {
    expect(parseQuantityToThousandths('1.2345')).toBeNull();
    expect(parseQuantityToThousandths('-1')).toBeNull();
    expect(parseQuantityToThousandths('abc')).toBeNull();
    expect(parseQuantityToThousandths('')).toBeNull();
  });
});

describe('formatQuantity', () => {
  it('drops decimals that are not needed', () => {
    expect(formatQuantity(2000)).toBe('2');
    expect(formatQuantity(2500)).toBe('2.5');
    expect(formatQuantity(1250)).toBe('1.25');
    expect(formatQuantity(125)).toBe('0.125');
    expect(formatQuantity(0)).toBe('0');
  });

  it('reads back what parse reads', () => {
    for (const text of ['0', '1', '2.5', '0.125', '999.999']) {
      expect(formatQuantity(parseQuantityToThousandths(text) as number)).toBe(
        text,
      );
    }
  });
});
