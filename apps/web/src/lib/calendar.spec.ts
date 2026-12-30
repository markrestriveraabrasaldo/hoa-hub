import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  clockText,
  dayText,
  fitEnd,
  localToday,
  monthDays,
  moveTime,
} from './calendar.ts';

describe('days of a calendar', () => {
  it('goes over the end of a month and a year', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
  });

  it('puts the 1st under its weekday', () => {
    const january = monthDays('2027-01');
    // A Friday.
    expect(january.before).toBe(5);
    expect(january.days).toHaveLength(31);
    expect(monthDays('2028-02').days.at(-1)).toBe('2028-02-29');
  });

  it('says the year only when it is far away', () => {
    expect(dayText('2027-01-02', '2026-12-30')).toBe('Sat, Jan 2');
    expect(dayText('2099-01-31', '2026-12-30')).toBe('Sat, Jan 31, 2099');
  });

  it('knows today on the clock of the person', () => {
    expect(localToday(new Date(2026, 11, 3, 0, 5))).toBe('2026-12-03');
  });
});

describe('times of a day', () => {
  it.each([
    ['00:00', '12:00 AM'],
    ['09:05', '9:05 AM'],
    ['12:30', '12:30 PM'],
    ['23:59', '11:59 PM'],
  ])('reads %s as %s', (time, text) => {
    expect(clockText(time)).toBe(text);
  });

  it('stays on the same day when it moves', () => {
    expect(moveTime('13:45', 30)).toBe('14:15');
    expect(moveTime('00:10', -30)).toBe('00:00');
    expect(moveTime('23:50', 30)).toBe('23:59');
  });
});

describe('an end that fits its start', () => {
  const start = '2027-01-02T14:00';

  it.each([
    ['before the start', '2026-12-30T18:00', '2027-01-02T18:00'],
    ['in time', '2027-01-03T10:00', '2027-01-03T10:00'],
    ['too late', '2027-01-09T10:00', '2027-01-03T10:00'],
    ['not picked', '', ''],
  ])('when it is %s', (_what, end, fitting) => {
    expect(fitEnd({ start, end }, 1)).toEqual({ start, end: fitting });
  });
});
