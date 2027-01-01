import { afterEach, describe, expect, it } from 'vitest';
import type { Change } from './draft.ts';
import { keepChanges, keptChanges } from './kept-changes.ts';

describe('changes to a map that wait on the device', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('Map changes that wait on the device: each HOA of one admin has its own', () => {
    const accountId = 7;
    const waiting: readonly Change[] = [
      { kind: 'removed', item: { key: '0190f0c2-0000-7000-8000-000000000001' } },
    ];
    keepChanges({ hoaId: 1, accountId }, waiting);
    expect(keptChanges({ hoaId: 2, accountId })).toEqual([]);
    // Nothing of the second HOA takes them away.
    keepChanges({ hoaId: 2, accountId }, []);
    expect(keptChanges({ hoaId: 1, accountId })).toEqual(waiting);
  });
});
