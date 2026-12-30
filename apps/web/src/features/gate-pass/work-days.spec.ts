import { describe, expect, it } from 'vitest';
import { daysText, hoursText, weekdayAt } from './work-days.ts';

describe('when household staff come', () => {
  it.each([
    [[], 'No days yet'],
    [[0, 1, 2, 3, 4, 5, 6], 'Every day'],
    [[1, 2, 3, 4, 5, 6], 'Mon to Sat'],
    [[1, 3, 5], 'Mon, Wed, Fri'],
    [[0, 6], 'Sun, Sat'],
    [[5, 6], 'Fri, Sat'],
    [[2], 'Tue'],
  ])('writes the days %j as %s', (days, text) => {
    expect(daysText(days)).toBe(text);
  });

  it('reads the day of the week where the HOA is', () => {
    const now = new Date('2026-12-30T17:00:00Z');
    expect(weekdayAt(now, 'Asia/Manila')).toEqual({ day: 4, name: 'Thursday' });
    expect(weekdayAt(now, 'UTC')).toEqual({ day: 3, name: 'Wednesday' });
  });

  it('writes the hours', () => {
    expect(hoursText({ workFrom: '07:00', workTo: '18:30' })).toBe('7:00 AM to 6:30 PM');
  });
});
