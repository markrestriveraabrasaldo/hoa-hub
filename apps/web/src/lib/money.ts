/** `₱1,500.00`. The backend sends every amount as a whole number of centavos. */
export function formatAmount(centavos: number, currency: string): string {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).format(centavos / 100);
}
