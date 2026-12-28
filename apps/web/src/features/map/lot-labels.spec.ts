import { describe, expect, it } from 'vitest';
import { labelLots } from './lot-labels.ts';
import type { MapLot } from './map-style.ts';

/** A lot one step wide and one step high, with its lower left corner at the given place. */
function lot(id: number, name: string, x = 0, y = 0): MapLot {
  const corners: [number, number][] = [
    [x, y],
    [x + 1, y],
    [x + 1, y + 1],
    [x, y + 1],
    [x, y],
  ];
  return { id, name, shape: { type: 'Polygon', coordinates: [corners] } };
}

describe('labelLots', () => {
  it.each([
    ['Block 5, Lot 12', 'Block 5', '12'],
    ['B5 L12', 'B5', '12'],
    ['Blk. 3 Lot 12A', 'Blk. 3', '12A'],
    ['Phase 2, Block 4, Lot 1', 'Phase 2, Block 4', '1'],
  ])('splits "%s" into its block and its number', (name, block, number) => {
    const { lotLabels, blockLabels } = labelLots([lot(1, name)]);

    expect(lotLabels.get(1)).toBe(number);
    expect(blockLabels.map((label) => label.name)).toEqual([block]);
  });

  it.each(['Lot 5', '12', 'Clubhouse lot', 'Block 9'])('keeps "%s" whole', (name) => {
    const { lotLabels, blockLabels } = labelLots([lot(1, name)]);

    expect(lotLabels.get(1)).toBe(name);
    expect(blockLabels).toEqual([]);
  });

  it('names a block once, in the middle of its lots', () => {
    const { blockLabels } = labelLots([
      lot(1, 'Block 1, Lot 1', 0, 1),
      lot(2, 'Block 1, Lot 2', 0, 0),
      lot(3, 'Block 1, Lot 3', 1, 1),
      lot(4, 'Block 1, Lot 4', 1, 0),
      lot(5, 'Block 2, Lot 1', 9, 9),
    ]);

    expect(blockLabels.map(({ name }) => name)).toEqual(['Block 1', 'Block 2']);
    expect(blockLabels[0]?.shape.coordinates).toEqual([1, 1]);
  });

  it('keeps the name of a bent block on the block', () => {
    const lots = [lot(1, 'Block 1, Lot 1', 0, 0), lot(2, 'Block 1, Lot 2', 0, 10)];
    const corners = lots.flatMap(({ shape }) => shape.coordinates.flat());

    const { blockLabels } = labelLots([...lots, lot(3, 'Block 1, Lot 3', 10, 0)]);

    expect([...corners, [10, 0], [10, 1]]).toContainEqual(blockLabels[0]?.shape.coordinates);
  });
});
