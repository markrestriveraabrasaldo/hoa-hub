import { clockText } from '../../lib/calendar.ts';
import { wallClock } from '../../lib/dates.ts';

/** From Sunday as 0, the way the backend counts them. */
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** When household staff come. A pass for visitors has none of it. */
export interface Work {
  readonly workDays: readonly number[];
  readonly workFrom: string;
  readonly workTo: string;
}

/** The days and hours of a pass, if it is one for household staff. */
export function workOf({
  workDays = null,
  workFrom = null,
  workTo = null,
}: {
  readonly workDays?: readonly number[] | null;
  readonly workFrom?: string | null;
  readonly workTo?: string | null;
}): Work | null {
  return workDays === null || workFrom === null || workTo === null
    ? null
    : { workDays, workFrom, workTo };
}

/** `Every day`, `Mon to Sat`, or `Mon, Wed, Fri`. The days are in order. */
export function daysText(days: readonly number[]): string {
  const [first] = days;
  if (first === undefined) {
    return 'No days yet';
  }
  if (days.length === DAY_NAMES.length) {
    return 'Every day';
  }
  const names = days.map((day) => DAY_NAMES[day] ?? '');
  const isRun = days.length > 2 && days.every((day, index) => day === first + index);
  return isRun ? `${names[0] ?? ''} to ${names.at(-1) ?? ''}` : names.join(', ');
}

const WEEKDAY = new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' });

/** The day of the week at a moment on a clock there, as its number and its name. */
export function weekdayAt(now: Date, timeZone: string) {
  const day = new Date(wallClock(now, timeZone).slice(0, 10));
  return { day: day.getUTCDay(), name: WEEKDAY.format(day) };
}

/** `7:00 AM to 6:00 PM`. */
export function hoursText({ workFrom, workTo }: Omit<Work, 'workDays'>): string {
  return `${clockText(workFrom)} to ${clockText(workTo)}`;
}
