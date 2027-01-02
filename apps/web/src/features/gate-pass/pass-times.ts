import type { Span } from '../../lib/calendar.ts';
import { dayAndTime, formatDay, shortDay, shortTime, wallClock } from '../../lib/dates.ts';
import { daysText, hoursText, type Work, workOf } from './work-days.ts';

/** When a pass can be used, and the time zone of the HOA it is for. */
export interface PassTimes {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly timeZone: string;
  /** Only of household staff. */
  readonly workDays?: readonly number[] | null;
  readonly workFrom?: string | null;
  readonly workTo?: string | null;
}

const MINUTE_MS = 60 * 1000;
const QUARTER_MS = 15 * MINUTE_MS;
/** Long enough to fill in the form before the start has passed. */
const FORM_MS = 5 * MINUTE_MS;

function dayOf(moment: Date, timeZone: string): string {
  return wallClock(moment, timeZone).slice(0, 10);
}

/** `2–8 PM`, or `9 AM–1:30 PM`. */
function timeRange(startsAt: Date, endsAt: Date, timeZone: string): string {
  const start = shortTime(startsAt, timeZone);
  const end = shortTime(endsAt, timeZone);
  const isSameHalf = start.slice(-2) === end.slice(-2);
  return `${isSameHalf ? start.slice(0, -3) : start}–${end}`;
}

/** A time on some day, to be written with others. */
const clockAt = (time: string) => new Date(`2026-01-01T${time}Z`);

/** `7 AM–6 PM`, of the hours that household staff come. */
function workRange({ workFrom, workTo }: Work): string {
  return timeRange(clockAt(workFrom), clockAt(workTo), 'UTC');
}

/** The last day of a pass, with its year: one for household staff can end in the next. */
function lastDay({ endsAt, timeZone }: PassTimes): string {
  return formatDay(dayOf(new Date(endsAt), timeZone));
}

/** `2:14 PM`. */
export function timeOfDay(at: string, timeZone: string): string {
  return shortTime(new Date(at), timeZone);
}

/** The time alone for a pass of one entry, whose day shows beside it, and with the day for a multi-day pass. */
export function visitTime(at: string, multiDay: boolean, timeZone: string): string {
  return multiDay ? dayAndTime(at, timeZone) : shortTime(new Date(at), timeZone);
}

/** The two short lines at the start of a stub: a day and its hours, or the first and the last day. */
export function stubTimes(times: PassTimes, now: Date): readonly [string, string] {
  const { timeZone } = times;
  const work = workOf(times);
  if (work !== null) {
    return [daysText(work.workDays), workRange(work)];
  }
  const startsAt = new Date(times.startsAt);
  const endsAt = new Date(times.endsAt);
  if (dayOf(startsAt, timeZone) === dayOf(endsAt, timeZone)) {
    const isToday = dayOf(startsAt, timeZone) === dayOf(now, timeZone);
    return [
      isToday ? 'Today' : shortDay(startsAt, timeZone),
      timeRange(startsAt, endsAt, timeZone),
    ];
  }
  const first = shortDay(startsAt, timeZone);
  const last = shortDay(endsAt, timeZone);
  const [month = '', day = ''] = first.split(' ');
  return last.startsWith(`${month} `)
    ? [month, `${day}–${last.slice(month.length + 1)}`]
    : [`${first} to`, last];
}

/** The same on the ticket, which has room for the hours of a pass over more days. */
export function ticketTimes(
  times: PassTimes,
): readonly { readonly label: string; readonly value: string }[] {
  const { timeZone } = times;
  const work = workOf(times);
  if (work !== null) {
    return [
      { label: daysText(work.workDays), value: hoursText(work) },
      { label: 'Until', value: lastDay(times) },
    ];
  }
  const startsAt = new Date(times.startsAt);
  const endsAt = new Date(times.endsAt);
  return dayOf(startsAt, timeZone) === dayOf(endsAt, timeZone)
    ? [
        { label: 'Date', value: shortDay(startsAt, timeZone) },
        { label: 'Time', value: timeRange(startsAt, endsAt, timeZone) },
      ]
    : [
        { label: 'Starts', value: dayAndTime(times.startsAt, timeZone) },
        { label: 'Ends', value: dayAndTime(times.endsAt, timeZone) },
      ];
}

/** `Dec 11, 2–8 PM`, or `Dec 12, 8 AM to Dec 16, 5 PM`. */
export function timesText(times: PassTimes): string {
  const work = workOf(times);
  if (work !== null) {
    return `${daysText(work.workDays)}, ${hoursText(work)}, until ${lastDay(times)}`;
  }
  const [first, second] = ticketTimes(times);
  return first?.label === 'Date'
    ? `${first.value}, ${second?.value ?? ''}`
    : `${first?.value ?? ''} to ${second?.value ?? ''}`;
}

/** The next quarter of an hour that is at least a few minutes ahead, on a clock where the HOA is. Where most visits start. */
export function nextQuarter(now: Date, timeZone: string): string {
  const next = Math.ceil((now.getTime() + FORM_MS) / QUARTER_MS) * QUARTER_MS;
  return wallClock(new Date(next), timeZone);
}

/**
 * The hours of an old pass on another day, on the clock where the HOA is. When
 * they have begun already on that day, it starts at `earliest` and is as long.
 */
export function sameHours(
  { startsAt, endsAt, timeZone }: PassTimes,
  day: string,
  earliest: string,
): Span {
  const [began = 0, ended = 0] = [startsAt, endsAt].map((at) =>
    Date.parse(`${wallClock(new Date(at), timeZone)}Z`),
  );
  const usual = `${day}T${new Date(began).toISOString().slice(11, 16)}`;
  const start = usual < earliest && day === earliest.slice(0, 10) ? earliest : usual;
  const end = new Date(Date.parse(`${start}Z`) + ended - began).toISOString().slice(0, 16);
  return { start, end };
}

/** The name of the HOA's time zone, for a member whose phone is on other time. */
export function otherTimeZone(now: Date, timeZone: string): string | undefined {
  const here = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (wallClock(now, here) === wallClock(now, timeZone)) {
    return undefined;
  }
  return new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'long' })
    .formatToParts(now)
    .find(({ type }) => type === 'timeZoneName')?.value;
}

/** `2026-12-11T14:00` from a form as `Dec 11, 2 PM`. It is on the HOA's clock already. */
export function draftTime(time: string): string {
  return time === '' ? 'Not set' : dayAndTime(`${time}Z`, 'UTC');
}
