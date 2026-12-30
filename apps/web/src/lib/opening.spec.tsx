import { render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useOpenApp } from './opening.ts';

function Page({ isReady }: { readonly isReady: boolean }) {
  useOpenApp(isReady);
  return null;
}

const opening = () => document.getElementById('opening');
let isStill = false;

beforeEach(() => {
  isStill = false;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('matchMedia', () => ({ matches: isStill }));
  const gate = document.createElement('div');
  gate.id = 'opening';
  document.body.append(gate);
});
afterEach(() => {
  opening()?.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('keeps the gate until there is something to see, and then opens it once', () => {
  vi.spyOn(performance, 'now').mockReturnValue(3000);
  const { rerender } = render(<Page isReady={false} />);
  expect(opening()?.className).toBe('');

  rerender(<Page isReady />);
  expect(opening()?.className).toBe('open');

  vi.advanceTimersByTime(1500);
  expect(opening()).toBeNull();
});

it('only fades when the app was there at once', () => {
  vi.spyOn(performance, 'now').mockReturnValue(200);
  render(<Page isReady />);
  expect(opening()?.className).toBe('quick');
});

it('is gone at once for someone who asked for less motion', () => {
  isStill = true;
  render(<Page isReady />);
  expect(opening()).toBeNull();
});
