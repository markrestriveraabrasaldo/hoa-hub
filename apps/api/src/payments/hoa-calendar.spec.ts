import { describe, expect, it } from 'vitest';
import {
  clockIn,
  dayIn,
  dayName,
  dayOfMonth,
  daysBefore,
  hourIn,
  monthAfter,
  monthName,
  monthOf,
  monthsAfter,
  weekdayOf,
} from './hoa-calendar.js';

describe('the calendar of an HOA', () => {
  it('turns the day at midnight in the HOA’s time zone', () => {
    const before = new Date('2027-02-28T15:59:59Z');
    const after = new Date('2027-02-28T16:00:00Z');

    expect(dayIn('Asia/Manila', before)).toBe('2027-02-28');
    expect(dayIn('Asia/Manila', after)).toBe('2027-03-01');
    expect(dayIn('America/New_York', after)).toBe('2027-02-28');
    expect(hourIn('Asia/Manila', before)).toBe(23);
    expect(hourIn('Asia/Manila', after)).toBe(0);
    expect(clockIn('Asia/Manila', before)).toBe('23:59');
    expect(clockIn('Asia/Manila', after)).toBe('00:00');
  });

  it('counts over the ends of months and years', () => {
    expect(monthOf('2026-12-31')).toBe('2026-12-01');
    expect(monthAfter('2026-12-01')).toBe('2027-01-01');
    expect(daysBefore('2027-03-01', 7)).toBe('2027-02-22');
    expect(monthsAfter('2026-12-31', 6)).toBe('2027-06-30');
    expect(monthsAfter('2027-01-31', 1)).toBe('2027-02-28');
    expect(monthsAfter('2026-12-15', 3)).toBe('2027-03-15');
    expect(weekdayOf('2027-01-03')).toBe(0);
    expect(weekdayOf('2027-01-09')).toBe(6);
    expect(dayOfMonth('2027-03-01', 5)).toBe('2027-03-05');
  });

  it('writes days for people', () => {
    expect(monthName('2026-12-01')).toBe('December 2026');
    expect(dayName('2026-12-15')).toBe('Dec 15, 2026');
  });
});
