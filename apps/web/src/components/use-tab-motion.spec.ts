import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useTabMotion } from './use-tab-motion.ts';

const at = (pathname: string, pageTab: number) => ({
  pathname,
  pageTab,
  litTab: pageTab,
  count: 4,
});

it('has the page come in from the side of its tab', () => {
  const { result, rerender } = renderHook(useTabMotion, { initialProps: at('/bills', 1) });
  expect(result.current).toEqual({ '--tab-count': 4, '--tab-lit': 1, '--enter-from': 1 });

  rerender(at('/passes', 0));
  expect(result.current).toMatchObject({ '--tab-lit': 0, '--enter-from': -1 });

  // Deeper in the same tab is on, not back.
  rerender(at('/passes/7', 0));
  expect(result.current).toMatchObject({ '--enter-from': 1 });

  // Opening More lights its tab, and moves no page.
  rerender({ ...at('/passes/7', 0), litTab: 3 });
  expect(result.current).toMatchObject({ '--tab-lit': 3, '--enter-from': 1 });
});
