import { describe, expect, it } from 'vitest';
import type { PolygonShape, Position } from './map-style.ts';
import { type Block, type Outline, splitBlock, toOutline, toPreview } from './split-block.ts';

const [A, B, C, D]: Outline = [
  [120.73, 15.21],
  [120.74, 15.21],
  [120.74, 15.206],
  [120.73, 15.206],
];
const ring = (...corners: Position[]): PolygonShape => ({
  type: 'Polygon',
  coordinates: [[...corners, ...corners.slice(0, 1)]],
});
const LOTS = Array.from({ length: 30 }, (_lot, index) => ({
  id: index + 1,
  name: `Block 5, Lot ${String(index + 1)}`,
}));
const block = (more: Partial<Block> = {}): Block => ({
  outline: [A, B, C, D],
  rows: '2',
  lotsInRow: '3',
  firstLotId: 1,
  isTurned: false,
  goesAround: false,
  ...more,
});
/** The ids of the lots from west to east, northern row first, or 0 for no lot. */
function onTheMap(split: ReturnType<typeof splitBlock>): number[][] {
  const placed = split.lots.map(({ lot, shape }) => {
    const corners = shape.coordinates.flat();
    return {
      id: lot?.id ?? 0,
      west: Math.min(...corners.map(([longitude]) => longitude)),
      north: Math.max(...corners.map(([, latitude]) => latitude)),
    };
  });
  const rows = [...new Set(placed.map(({ north }) => north))].toSorted((a, b) => b - a);
  return rows.map((row) =>
    placed
      .filter(({ north }) => north === row)
      .toSorted((a, b) => a.west - b.west)
      .map(({ id }) => id),
  );
}

describe('the outline of a block', () => {
  it('takes four corners, whichever way around they were tapped', () => {
    expect(toOutline(ring(A, B, C, D))).toEqual([A, B, C, D]);
    expect(toOutline(ring(A, D, C, B))).toEqual([A, D, C, B]);
  });

  it.each([
    ['three corners', ring(A, B, C)],
    ['five corners', ring(A, B, C, [120.735, 15.205], D)],
    ['an outline that crosses itself', ring(A, C, B, D)],
    ['a corner that points inward', ring(A, B, [120.732, 15.209], D)],
    ['a line', { type: 'LineString' as const, coordinates: [A, B] }],
  ])('refuses %s', (_what, shape) => {
    expect(toOutline(shape)).toBeUndefined();
  });
});

describe('splitting a block', () => {
  it('numbers each row the same way, from the first corner', () => {
    expect(onTheMap(splitBlock(block(), LOTS))).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(onTheMap(splitBlock(block({ outline: [C, D, A, B] }), LOTS))).toEqual([
      [6, 5, 4],
      [3, 2, 1],
    ]);
  });

  it('turns the numbering around, and lets it go around the block', () => {
    expect(onTheMap(splitBlock(block({ isTurned: true }), LOTS))).toEqual([
      [3, 2, 1],
      [6, 5, 4],
    ]);
    expect(onTheMap(splitBlock(block({ goesAround: true }), LOTS))).toEqual([
      [1, 2, 3],
      [6, 5, 4],
    ]);
    expect(onTheMap(splitBlock(block({ isTurned: true, goesAround: true }), LOTS))).toEqual([
      [3, 2, 1],
      [4, 5, 6],
    ]);
  });

  it('runs the rows along the longer side, whichever side was tapped first', () => {
    expect(onTheMap(splitBlock(block({ outline: [A, D, C, B] }), LOTS))).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
  });

  it('gives neighbours the very same corners, also when the block is crooked', () => {
    const crooked: Outline = [A, [120.7413, 15.2107], [120.7398, 15.2061], [120.7291, 15.2053]];
    const { lots } = splitBlock(block({ outline: crooked, rows: '3', lotsInRow: '7' }), LOTS);
    const times = new Map<string, number>();
    for (const corner of lots.flatMap(({ shape }) => shape.coordinates[0]?.slice(0, 4) ?? [])) {
      times.set(corner.join(), (times.get(corner.join()) ?? 0) + 1);
    }

    // One of its own for each place where lines meet: 4 rows of 8.
    expect(times.size).toBe(32);
    expect([...times.values()].filter((count) => count === 4)).toHaveLength(12);
    for (const corner of crooked) {
      expect(times.get(corner.join())).toBe(1);
    }
  });

  it('starts from the picked lot, and skips the lots that are on the map', () => {
    const left = LOTS.filter(({ id }) => id !== 6);
    expect(onTheMap(splitBlock(block({ firstLotId: 4 }), left))).toEqual([
      [4, 5, 7],
      [8, 9, 10],
    ]);
  });

  it('leaves the last shapes without a lot when there are not enough', () => {
    const split = splitBlock(block({ firstLotId: 27 }), LOTS);
    expect(onTheMap(split)).toEqual([
      [27, 28, 29],
      [30, 0, 0],
    ]);
    expect(toPreview(block(), split).map(({ mark }) => mark)).toEqual([
      'selected',
      'selected',
      'selected',
      'selected',
      'problem',
      'problem',
    ]);
    expect(splitBlock(block({ firstLotId: null }), []).lots).toHaveLength(6);
  });

  it.each(['0', '11', '', '-1', '1.5', 'two'])('refuses %j rows', (rows) => {
    const split = splitBlock(block({ rows }), LOTS);
    expect(split.lots).toEqual([]);
    expect(split.rowsProblem).toBe('Use a whole number from 1 to 10.');
    // The outline stays on the map.
    expect(toPreview(block(), split)).toHaveLength(1);
  });

  it.each(['0', '101', '', '-1', '1.5'])('refuses %j lots in a row', (lotsInRow) => {
    const split = splitBlock(block({ rows: '1', lotsInRow }), LOTS);
    expect(split.lots).toEqual([]);
    expect(split.lotsInRowProblem).toBe('Use a whole number from 1 to 100.');
  });

  it('makes up to 200 lots at once', () => {
    expect(splitBlock(block({ rows: '2', lotsInRow: '100' }), LOTS).lots).toHaveLength(200);
    const split = splitBlock(block({ rows: '3', lotsInRow: '67' }), LOTS);
    expect(split.lots).toEqual([]);
    expect(split.lotsInRowProblem).toBe('This makes 201 lots. Split up to 200 at once.');
  });
});
