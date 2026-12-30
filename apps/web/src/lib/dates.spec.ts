import { describe, expect, it } from 'vitest';
import {
  formatDay,
  formatMonth,
  monthName,
  nextMonths,
  sinceText,
  timeAgo,
  wallClock,
} from './dates.ts';

it('writes a day and a month without moving them to another time zone', () => {
  expect(formatDay('2026-12-01')).toBe('Dec 1, 2026');
  expect(formatMonth('2026-12-01')).toBe('December 2026');
  expect(monthName('2026-12-01')).toBe('December');
});

it('lists the months ahead, over the end of a year', () => {
  expect(nextMonths(new Date(2026, 10, 30), 3)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01']);
});

it('says what a clock shows in another time zone', () => {
  const moment = new Date('2026-12-28T16:05:00Z');
  expect(wallClock(moment, 'Asia/Manila')).toBe('2026-12-29T00:05');
  expect(wallClock(moment, 'UTC')).toBe('2026-12-28T16:05');
});

describe('how long ago something was', () => {
  const now = new Date('2026-12-31T01:30:00Z');

  it.each([
    ['2026-12-31T01:29:40Z', 'just now'],
    // The clock of this device is behind.
    ['2026-12-31T01:32:00Z', 'just now'],
    ['2026-12-31T01:27:00Z', '3 minutes ago'],
    ['2026-12-31T00:30:00Z', '1 hour ago'],
    ['2026-12-30T11:30:00Z', '14 hours ago'],
    ['2026-12-28T01:00:00Z', '3 days ago'],
  ])('%s is %s', (at, text) => {
    expect(timeAgo(at, now)).toBe(text);
  });

  // It is 9:30 AM on December 31 in Manila.
  it.each([
    ['2026-12-30T22:02:00Z', '6:02 AM'],
    ['2026-12-30T15:59:00Z', 'yesterday 11:59 PM'],
    ['2026-12-28T22:00:00Z', 'Dec 29, 6 AM'],
  ])('%s was at %s', (at, text) => {
    expect(sinceText(at, now, 'Asia/Manila')).toBe(text);
  });
});
