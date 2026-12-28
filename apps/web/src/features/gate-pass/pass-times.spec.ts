import { describe, expect, it } from 'vitest';
import { nextQuarter, otherTimeZone, stubTimes, ticketTimes, timesText } from './pass-times.ts';

const timeZone = 'Asia/Manila';
const NOW = new Date('2026-12-11T03:00:00Z');
const pass = (from: string, to: string) => ({
  startsAt: new Date(`${from}:00+08:00`).toISOString(),
  endsAt: new Date(`${to}:00+08:00`).toISOString(),
  timeZone,
});

describe('the times of a pass', () => {
  it.each([
    ['today', '2026-12-11T14:00', '2026-12-11T20:00', ['Today', '2–8 PM']],
    ['over noon', '2026-12-12T09:00', '2026-12-12T13:30', ['Dec 12', '9 AM–1:30 PM']],
    ['over more days', '2026-12-12T08:00', '2026-12-16T17:00', ['Dec', '12–16']],
    ['over two months', '2026-12-30T08:00', '2027-01-02T17:00', ['Dec 30 to', 'Jan 2']],
  ])('fit on a stub, %s', (_what, from, to, lines) => {
    expect(stubTimes(pass(from, to), NOW)).toEqual(lines);
  });

  it('say on the ticket at what time the first and the last day start and end', () => {
    expect(ticketTimes(pass('2026-12-11T14:00', '2026-12-11T20:00'))).toEqual([
      { label: 'Date', value: 'Dec 11' },
      { label: 'Time', value: '2–8 PM' },
    ]);
    expect(ticketTimes(pass('2026-12-11T22:00', '2026-12-12T02:00'))).toEqual([
      { label: 'Starts', value: 'Dec 11, 10 PM' },
      { label: 'Ends', value: 'Dec 12, 2 AM' },
    ]);
  });

  it('fit in one line for an admin', () => {
    expect(timesText(pass('2026-12-11T14:00', '2026-12-11T20:00'))).toBe('Dec 11, 2–8 PM');
    expect(timesText(pass('2026-12-12T08:00', '2026-12-16T17:00'))).toBe(
      'Dec 12, 8 AM to Dec 16, 5 PM',
    );
  });

  it('start at a quarter of an hour where the HOA is, with time left for the form', () => {
    expect(nextQuarter(new Date('2026-12-11T15:46:00Z'), timeZone)).toBe('2026-12-12T00:00');
    expect(nextQuarter(new Date('2026-12-11T15:40:00Z'), timeZone)).toBe('2026-12-11T23:45');
    expect(nextQuarter(new Date('2026-12-11T15:41:00Z'), timeZone)).toBe('2026-12-12T00:00');
  });

  it('name the time zone only when the phone is on other time', () => {
    const here = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(otherTimeZone(NOW, here)).toBeUndefined();
    expect(otherTimeZone(NOW, 'Pacific/Kiritimati')).toBe('Line Islands Time');
  });
});
