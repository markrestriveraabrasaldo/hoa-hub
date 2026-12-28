/** Dates without a time are the same day everywhere, so they are read and written as UTC. */
const DAY = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const MONTH_NAME = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' });

/** `2026-12-15` as `Dec 15, 2026`. */
export function formatDay(day: string): string {
  return DAY.format(new Date(day));
}

/** `2026-12-01` as `December 2026`. */
export function formatMonth(day: string): string {
  return MONTH.format(new Date(day));
}

/** `2026-12-01` as `December`, where the year is close by. */
export function monthName(day: string): string {
  return MONTH_NAME.format(new Date(day));
}

/** The 1st of each of the next months, as `2027-01-01`. This month is not one of them. */
export function nextMonths(now: Date, count: number): string[] {
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1 + index, 1)).toISOString().slice(0, 10),
  );
}

/** What a clock in this time zone shows at a moment, such as `2026-12-29T14:05`. */
export function wallClock(moment: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(moment);
  const part = (wanted: string) => parts.find(({ type }) => type === wanted)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}
