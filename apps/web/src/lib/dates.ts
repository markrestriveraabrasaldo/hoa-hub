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

/** `Dec 11`. */
export function shortDay(moment: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en', { timeZone, month: 'short', day: 'numeric' }).format(moment);
}

/** `2 PM`, or `2:30 PM`. */
export function shortTime(moment: Date, timeZone: string): string {
  const isOnTheHour = wallClock(moment, timeZone).endsWith(':00');
  return new Intl.DateTimeFormat('en', {
    timeZone,
    hour: 'numeric',
    ...(isOnTheHour ? {} : { minute: '2-digit' }),
  })
    .format(moment)
    .replaceAll(/\s/g, ' ');
}

/** `Dec 11, 1:40 PM`. */
export function dayAndTime(at: string, timeZone: string): string {
  const moment = new Date(at);
  return `${shortDay(moment, timeZone)}, ${shortTime(moment, timeZone)}`;
}

/** `2027-01-10` as `Jan 10`, for a day that is close by. */
export function nearDay(day: string): string {
  return shortDay(new Date(day), 'UTC');
}

const AGO = new Intl.RelativeTimeFormat('en');
const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_HOURS = 24;

/** `just now`, `3 minutes ago`, `14 hours ago` or `2 days ago`. */
export function timeAgo(at: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(at).getTime()) / MINUTE_MS);
  // The clock of this device may be a little behind.
  if (minutes < 1) {
    return 'just now';
  }
  const hours = Math.floor(minutes / HOUR_MINUTES);
  if (hours < 1) {
    return AGO.format(-minutes, 'minute');
  }
  return hours < DAY_HOURS
    ? AGO.format(-hours, 'hour')
    : AGO.format(-Math.floor(hours / DAY_HOURS), 'day');
}

/** `6:02 AM`, `yesterday 6:02 AM` or `Dec 11, 6:02 AM`, on the clock of this time zone. */
export function sinceText(at: string, now: Date, timeZone: string): string {
  const moment = new Date(at);
  const dayOf = (one: Date) => new Date(wallClock(one, timeZone).slice(0, 10)).getTime();
  const days = Math.round((dayOf(now) - dayOf(moment)) / (DAY_HOURS * HOUR_MINUTES * MINUTE_MS));
  const time = shortTime(moment, timeZone);
  return days <= 0 ? time : days === 1 ? `yesterday ${time}` : dayAndTime(at, timeZone);
}
