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

  describe('at the ends of a block', () => {
    const METER = 1 / 111_320;
    /** Lots of 10 by 5 meters, one above the other. */
    const column = (block: string, count: number, x: number, y: number) =>
      Array.from({ length: count }, (_, index): MapLot => {
        const [west, south] = [x * METER, (y + index * 5) * METER];
        const [east, north] = [west + 10 * METER, south + 5 * METER];
        return {
          id: `${block}-${index}`,
          name: `${block}, Lot ${index + 1}`,
          shape: {
            type: 'Polygon',
            coordinates: [
              [
                [west, south],
                [east, south],
                [east, north],
                [west, north],
                [west, south],
              ],
            ],
          },
        };
      });
    const endsOf = (lots: readonly MapLot[], block: string) =>
      labelLots(lots)
        .blockEndLabels.filter(({ name }) => name === block)
        .map(({ anchor, order, shape }) => ({
          anchor,
          order,
          y: Math.round(shape.coordinates[1] / METER),
        }));

    it('names a long block above and below its lots', () => {
      const ends = endsOf(column('Block 1', 12, 0, 0), 'Block 1');

      expect(ends).toHaveLength(2);
      expect(ends).toContainEqual(expect.objectContaining({ anchor: 'bottom', y: 60 }));
      expect(ends).toContainEqual(expect.objectContaining({ anchor: 'top', y: 0 }));
    });

    it('names a block that runs east to west beside its lots', () => {
      const lots = Array.from({ length: 12 }, (_, index) =>
        column('Block 1', 1, index * 10, 0).map((one) => ({ ...one, id: index })),
      ).flat();
      const ends = labelLots(lots).blockEndLabels.map(({ anchor, shape }) => ({
        anchor,
        x: Math.round(shape.coordinates[0] / METER),
      }));

      expect(ends).toHaveLength(2);
      expect(ends).toContainEqual({ anchor: 'left', x: 120 });
      expect(ends).toContainEqual({ anchor: 'right', x: 0 });
    });

    it('names a short block once', () => {
      expect(endsOf(column('Block 1', 4, 0, 0), 'Block 1')).toHaveLength(1);
    });

    it('leaves out the end that is next to another block', () => {
      const lots = [...column('Block 1', 12, 0, 0), ...column('Block 2', 12, 0, 66)];

      expect(endsOf(lots, 'Block 1')).toEqual([{ anchor: 'top', order: 0, y: 0 }]);
      expect(endsOf(lots, 'Block 2')).toEqual([{ anchor: 'bottom', order: 0, y: 126 }]);
    });

    it('gives every label its own id', () => {
      const { blockLabels, blockEndLabels } = labelLots([
        ...column('Block 1', 12, 0, 0),
        ...column('Block 2', 3, 90, 0),
      ]);
      const ids = [...blockLabels, ...blockEndLabels].map(({ id }) => id);

      expect(new Set(ids).size).toBe(ids.length);
    });
  });
});
