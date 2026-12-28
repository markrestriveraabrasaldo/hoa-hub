import { expect, it } from 'vitest';
import { formatDay, formatMonth, monthName, nextMonths } from './dates.ts';

it('writes a day and a month without moving them to another time zone', () => {
  expect(formatDay('2026-12-01')).toBe('Dec 1, 2026');
  expect(formatMonth('2026-12-01')).toBe('December 2026');
  expect(monthName('2026-12-01')).toBe('December');
});

it('lists the months ahead, over the end of a year', () => {
  expect(nextMonths(new Date(2026, 10, 30), 3)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01']);
});
