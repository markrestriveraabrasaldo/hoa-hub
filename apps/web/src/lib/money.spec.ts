import { describe, expect, it } from 'vitest';
import { formatAmount } from './money.ts';

describe('formatAmount', () => {
  it.each([
    [150_000, 'PHP', '₱1,500.00'],
    [5, 'PHP', '₱0.05'],
    [0, 'PHP', '₱0.00'],
    [1_000_000_010, 'USD', '$10,000,000.10'],
  ])('writes %i centavos of %s as %s', (centavos, currency, text) => {
    expect(formatAmount(centavos, currency)).toBe(text);
  });
});
