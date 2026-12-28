/** Dates without a time are the same day everywhere, so they are read and written as UTC. */
const DAY = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** `2026-12-15` as `Dec 15, 2026`. */
export function formatDay(day: string): string {
  return DAY.format(new Date(day));
}

/** `2026-12-01` as `December 2026`. */
export function formatMonth(day: string): string {
  return MONTH.format(new Date(day));
}
