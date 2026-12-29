import { expect, it } from 'vitest';
import { toHex } from './hex-color.ts';

it('keeps a color of six digits', () => {
  expect(toHex('#173B2D')).toBe('#173B2D');
});

it('spells out a color that the production build shortened', () => {
  expect(toHex('#fff')).toBe('#ffffff');
  expect(toHex('#1a9')).toBe('#11aa99');
});

it.each(['white', '#ffff', 'rgb(1, 2, 3)', ''])('refuses %j', (color) => {
  expect(() => toHex(color)).toThrow(TypeError);
});
