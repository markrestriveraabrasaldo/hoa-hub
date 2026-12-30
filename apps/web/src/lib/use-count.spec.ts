import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useCount } from './use-count.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

function countFrom(from: number, to: number): number[] {
  const seen: number[] = [];
  const { rerender } = renderHook(
    ({ value }) => {
      seen.push(useCount(value));
    },
    { initialProps: { value: from } },
  );
  rerender({ value: to });
  return seen;
}

it('counts down, and ends at exactly the new amount', async () => {
  const moving = window.matchMedia('(any-media)');
  vi.spyOn(window, 'matchMedia').mockImplementation(() => moving);
  const seen = countFrom(150_000, 50_000);

  await waitFor(
    () => {
      expect(seen.at(-1)).toBe(50_000);
    },
    { timeout: 3000 },
  );
  expect(seen.length).toBeGreaterThan(5);
  expect(seen).toEqual(seen.toSorted((a, b) => b - a));
});

it('jumps there when less motion is asked for', () => {
  expect(new Set(countFrom(150_000, 50_000))).toEqual(new Set([150_000, 50_000]));
});
