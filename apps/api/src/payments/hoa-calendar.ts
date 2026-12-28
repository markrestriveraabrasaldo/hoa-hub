/** A calendar day, such as `2026-12-15`. Days compare in order as text. */
export type Day = string;

/** What day it is in an HOA's time zone, which decides when bills are made and are overdue. */
export function dayIn(timeZone: string, now: Date): Day {
  // Canada writes dates the way PostgreSQL does: 2026-12-15.
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
}

/** The hour of the day in an HOA's time zone, from 0 to 23. */
export function hourIn(timeZone: string, now: Date): number {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' });
  return Number(hour.format(now));
}

/** `2026-12-15` is in the month `2026-12-01`. */
export function monthOf(day: Day): Day {
  return `${day.slice(0, 7)}-01`;
}

/** The month after this one. */
export function monthAfter(month: Day): Day {
  const date = new Date(`${month}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

export function daysBefore(day: Day, days: number): Day {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

/** This day of the month, such as the 15th of December. */
export function dayOfMonth(month: Day, day: number): Day {
  return `${month.slice(0, 8)}${String(day).padStart(2, '0')}`;
}

/** `December 2026` for a month, for emails. */
export function monthName(month: Day): string {
  return new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}T00:00:00Z`),
  );
}

/** `Dec 15, 2026`, for emails. */
export function dayName(day: Day): string {
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );
}
