import { describe, expect, it } from 'vitest';
import { scaleOf } from './smaller-photo.ts';

describe('how much smaller a photo gets', () => {
  it.each([
    ['a photo from a phone', { width: 3024, height: 4032 }, 1800, 2400],
    ['a long screenshot, which keeps its width', { width: 1080, height: 9000 }, 1080, 9000],
    ['one that is small already', { width: 800, height: 600 }, 800, 600],
    ['one with more dots than a phone can draw', { width: 1700, height: 20_000 }, 1166, 13_720],
  ])('%s', (_, size, width, height) => {
    const scale = scaleOf(size);

    expect(Math.round(size.width * scale)).toBe(width);
    expect(Math.round(size.height * scale)).toBe(height);
  });
});
