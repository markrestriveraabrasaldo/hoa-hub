import { describe, expect, it } from 'vitest';
import { amountSchema, formatAmount, MAX_AMOUNT } from './money.js';

describe('an amount as typed', () => {
  it.each([
    ['1500', 150_000],
    ['1500.5', 150_050],
    ['1500.00', 150_000],
    ['0.01', 1],
    // As decimal numbers, 1.15 * 100 and 4.35 * 100 are not whole.
    ['1.15', 115],
    ['4.35', 435],
    [' 200.00 ', 20_000],
    ['10000000.00', MAX_AMOUNT],
  ])('%j is %i centavos', (typed, centavos) => {
    expect(amountSchema.parse(typed)).toBe(centavos);
  });

  it.each([
    ['zero', '0'],
    ['zero with decimals', '0.00'],
    ['negative', '-1500'],
    ['3 decimals', '1500.005'],
    ['text', 'one thousand'],
    ['empty', ''],
    ['a currency', 'PHP 1500'],
    ['a comma', '1,50'],
    ['scientific notation', '1e3'],
    ['no digit before the point', '.50'],
    ['no digit after the point', '1500.'],
    ['one centavo over the limit', '10000000.01'],
    ['very long', '9'.repeat(400)],
    ['a number instead of text', 1500],
    ['nothing at all', undefined],
  ])('is refused when it is %s', (_, typed) => {
    const result = amountSchema.safeParse(typed);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/^Enter /);
  });
});

describe('an amount as shown', () => {
  it.each([
    [150_000, 'PHP 1,500.00'],
    [5, 'PHP 0.05'],
    [0, 'PHP 0.00'],
    [-50_050, '-PHP 500.50'],
    [MAX_AMOUNT, 'PHP 10,000,000.00'],
    [Number.MAX_SAFE_INTEGER, 'PHP 90,071,992,547,409.91'],
  ])('%i centavos is %s', (centavos, shown) => {
    expect(formatAmount(centavos, 'PHP')).toBe(shown);
  });

  it('is never made from a part of a centavo', () => {
    expect(() => formatAmount(1.5, 'PHP')).toThrow('whole number of centavos');
  });
});
