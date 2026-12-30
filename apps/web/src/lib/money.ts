const AMOUNT = /^(?<whole>\d{1,8})(?:\.(?<cents>\d{1,2}))?$/;

/**
 * What someone typed, as centavos, to show it before it is sent. Taken apart
 * like the backend does it, never read as a decimal number. `null` when the
 * backend would refuse it.
 */
export function centavosIn(typed: string): number | null {
  const parts = AMOUNT.exec(typed.trim())?.groups;
  if (parts === undefined) {
    return null;
  }
  const centavos = Number(parts['whole']) * 100 + Number((parts['cents'] ?? '').padEnd(2, '0'));
  return centavos === 0 || centavos > 1_000_000_000 ? null : centavos;
}

/** `₱1,500.00`. The backend sends every amount as a whole number of centavos. */
export function formatAmount(centavos: number, currency: string): string {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).format(centavos / 100);
}
