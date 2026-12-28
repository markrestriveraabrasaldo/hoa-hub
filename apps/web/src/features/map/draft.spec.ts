import { describe, expect, it } from 'vitest';
import {
  applyChanges,
  type Draft,
  type DraftLot,
  fitChanges,
  lotsNotOnMap,
  toMapLots,
} from './draft.ts';

const PIN = { type: 'Point' as const, coordinates: [120.735, 15.205] as [number, number] };
const LOTS = [
  { id: 1, name: 'Lot 1' },
  { id: 2, name: 'Lot 2' },
];

const lot = (key: string, lotId: number | null, lotName: string | null = null): DraftLot => ({
  key,
  lotId,
  lotName: lotId === null ? lotName : `Lot ${lotId}`,
  street: null,
  shape: PIN,
});
const draft = (...lots: DraftLot[]): Draft => ({ lots, places: [], roads: [], plan: null });

describe('applyChanges', () => {
  it('adds, changes in place and takes off', () => {
    const changed = applyChanges(draft(lot('a', 1), lot('b', 2)), [
      { kind: 'lot', item: lot('a', null) },
      { kind: 'lot', item: lot('c', 1) },
      { kind: 'removed', item: { key: 'b' } },
    ]);

    expect(changed.lots).toEqual([lot('a', null), lot('c', 1)]);
  });
});

describe('fitChanges', () => {
  it('lets go of a lot that was drawn by someone else or taken off the list since then', () => {
    const fitted = fitChanges(
      [
        { kind: 'lot', item: lot('a', 1) },
        { kind: 'lot', item: lot('b', 2) },
        { kind: 'lot', item: lot('c', 3) },
      ],
      draft(lot('x', 1)),
      LOTS,
    );

    expect(fitted.map(({ item }) => item)).toEqual([lot('a', null), lot('b', 2), lot('c', null)]);
  });

  it('keeps a lot that its own shape had already', () => {
    const changes = [{ kind: 'lot' as const, item: lot('a', 1) }];
    expect(fitChanges(changes, draft(lot('a', 1)), LOTS)).toEqual(changes);
  });
});

it('lists the lots that have no shape or pin', () => {
  expect(lotsNotOnMap(draft(lot('a', 1), lot('b', null)), LOTS)).toEqual([
    { id: 2, name: 'Lot 2' },
  ]);
});

it('marks the open shape, and shapes without a lot', () => {
  const lots = toMapLots([lot('a', 1), lot('b', 2), lot('c', null, 'Lot 40')], 'a');
  expect(lots.map(({ name, mark }) => [name, mark])).toEqual([
    ['Lot 1', 'selected'],
    ['Lot 2', undefined],
    ['Lot 40', 'problem'],
  ]);
});
