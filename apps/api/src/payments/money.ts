import { z } from 'zod';

/**
 * Money is a whole number of centavos everywhere in the code and the database
 * (add-manual-payment, design Decision 2). It is text with 2 decimals only
 * where a person types or reads it.
 */
export type Centavos = number;

/** PHP 10,000,000.00. The most one amount can be. */
export const MAX_AMOUNT: Centavos = 1_000_000_000;

const AMOUNT = /^(?<whole>\d{1,15})(?:\.(?<cents>\d{1,2}))?$/;

/**
 * An amount as someone typed it, such as `1500` or `1500.50`. The text is
 * taken apart, never read as a decimal number, so nothing is rounded.
 */
export const amountSchema = z
  .string('Enter an amount, such as 1500.00.')
  .transform((typed, context) => {
    const parts = AMOUNT.exec(typed.trim())?.groups;
    if (parts === undefined) {
      context.addIssue('Enter an amount above 0 with at most 2 decimals, such as 1500.00.');
      return z.NEVER;
    }
    const centavos = Number(parts['whole']) * 100 + Number((parts['cents'] ?? '').padEnd(2, '0'));
    if (centavos === 0) {
      context.addIssue('Enter an amount above 0.');
      return z.NEVER;
    }
    if (centavos > MAX_AMOUNT) {
      context.addIssue('Enter at most 10,000,000.00.');
      return z.NEVER;
    }
    return centavos;
  });

/** `PHP 1,500.00`, for emails and messages. Exact at any size a balance can reach. */
export function formatAmount(centavos: Centavos, currency: string): string {
  if (!Number.isSafeInteger(centavos)) {
    throw new TypeError('An amount is a whole number of centavos.');
  }
  const size = Math.abs(centavos);
  const cents = size % 100;
  const whole = ((size - cents) / 100).toLocaleString('en-US');
  return `${centavos < 0 ? '-' : ''}${currency} ${whole}.${String(cents).padStart(2, '0')}`;
}

/**
 * A currency code, such as `PHP`. Only currencies with 2 decimals, because
 * every amount is a whole number of hundredths.
 */
export const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(
    (code) =>
      Intl.supportedValuesOf('currency').includes(code) &&
      new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions()
        .maximumFractionDigits === 2,
    'Enter a currency code, such as PHP.',
  );
