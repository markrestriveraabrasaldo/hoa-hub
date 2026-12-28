import { expect, it } from 'vitest';
import { formatDay, formatMonth } from './dates.ts';

it('writes a day and a month without moving them to another time zone', () => {
  expect(formatDay('2026-12-01')).toBe('Dec 1, 2026');
  expect(formatMonth('2026-12-01')).toBe('December 2026');
});
