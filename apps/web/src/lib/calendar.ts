/** Days as `2026-12-30`, times as `14:05` and months as `2026-12`, all on the clock of one place. */
const WEEKDAY = new Intl.DateTimeFormat('en', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const WHOLE_DAY = new Intl.DateTimeFormat('en', { dateStyle: 'full', timeZone: 'UTC' });
const DAY_MS = 24 * 60 * 60 * 1000;
const HALF_YEAR_DAYS = 180;
const DAY_MINUTES = 24 * 60;

const read = (day: string): Date => new Date(`${day}T00:00:00Z`);
const write = (date: Date): string => date.toISOString().slice(0, 10);

/** Today where the person is. */
export function localToday(now = new Date()): string {
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(day: string, count: number): string {
  return write(new Date(read(day).getTime() + count * DAY_MS));
}

/** How many days from one to a later one. */
export function daysBetween(day: string, later: string): number {
  return Math.round((read(later).getTime() - read(day).getTime()) / DAY_MS);
}

/** The month that is `count` months on. */
export function addMonths(month: string, count: number): string {
  const date = read(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return write(date).slice(0, 7);
}

/** The days of a month, and how many places are empty before the 1st in a week that starts on Sunday. */
export function monthDays(month: string): {
  readonly before: number;
  readonly days: readonly string[];
} {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const count = Number(last.slice(8));
  return {
    before: read(first).getUTCDay(),
    days: Array.from({ length: count }, (_, index) => addDays(first, index)),
  };
}

/** `Sat, Jan 2`, with the year when it is far from today. */
export function dayText(day: string, today: string): string {
  const text = WEEKDAY.format(read(day));
  const isFar = Math.abs(read(day).getTime() - read(today).getTime()) > HALF_YEAR_DAYS * DAY_MS;
  return isFar ? `${text}, ${day.slice(0, 4)}` : text;
}

/** `Saturday, January 2, 2027`. */
export function wholeDayText(day: string): string {
  return WHOLE_DAY.format(read(day));
}

/** `2:05 PM`. */
export function clockText(time: string): string {
  const minutes = minutesOf(time);
  const hour = Math.floor(minutes / 60);
  return `${String(hour % 12 || 12)}:${pad(minutes % 60)} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Minutes later, or earlier. It stays on the same day. */
export function moveTime(time: string, minutes: number): string {
  const moved = Math.min(DAY_MINUTES - 1, Math.max(0, minutesOf(time) + minutes));
  return `${pad(Math.floor(moved / 60))}:${pad(moved % 60)}`;
}

/** A start and an end, as `2026-12-30T14:00`. Empty until they are picked. */
export interface Span {
  readonly start: string;
  readonly end: string;
}

/** The same with an end day that is allowed: not before the start, and at most `days` after it. */
export function fitEnd({ start, end }: Span, days: number): Span {
  if (start === '' || end === '') {
    return { start, end };
  }
  const first = start.slice(0, 10);
  const last = addDays(first, days);
  const day = end.slice(0, 10);
  const fitting = day < first ? first : day > last ? last : day;
  return { start, end: `${fitting}${end.slice(10)}` };
}

function minutesOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
