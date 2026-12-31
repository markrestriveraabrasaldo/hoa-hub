import { describe, expect, it } from 'vitest';
import type { PolygonShape, Position } from './map-style.ts';
import {
  type Block,
  firstNumbering,
  type Outline,
  splitBlock,
  toOutline,
  toPreview,
} from './split-block.ts';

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
  numbering: 'list',
  blockName: '',
  firstNumber: '1',
  areaId: null,
  firstLotId: 1,
  isTurned: false,
  order: 'rows',
  isSwapped: false,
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
    expect(onTheMap(splitBlock(block({ order: 'around' }), LOTS))).toEqual([
      [1, 2, 3],
      [6, 5, 4],
    ]);
    expect(onTheMap(splitBlock(block({ isTurned: true, order: 'around' }), LOTS))).toEqual([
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

/** Of Block 5, so that its lots are those on the list. */
const oddEven = (more: Partial<Block> = {}): Block =>
  block({ order: 'oddEven', numbering: 'typed', blockName: 'Block 5', ...more });

describe('odd lots on one side and even ones on the other', () => {
  it('gives each side every second number, in the order of the numbers', () => {
    const split = splitBlock(oddEven(), LOTS);
    expect(onTheMap(split)).toEqual([
      [1, 3, 5],
      [2, 4, 6],
    ]);
    expect(split.lots.map(({ lot }) => lot?.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('swaps the sides, and starts from the other end', () => {
    const swapped = splitBlock(oddEven({ isSwapped: true }), LOTS);
    expect(onTheMap(swapped)).toEqual([
      [2, 4, 6],
      [1, 3, 5],
    ]);
    expect(swapped.lots.map(({ lot }) => lot?.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(onTheMap(splitBlock(oddEven({ isTurned: true }), LOTS))).toEqual([
      [5, 3, 1],
      [6, 4, 2],
    ]);
  });

  it('numbers one side only when there is one row', () => {
    expect(onTheMap(splitBlock(oddEven({ rows: '1' }), LOTS))).toEqual([[1, 3, 5]]);
    expect(onTheMap(splitBlock(oddEven({ rows: '1', isSwapped: true }), LOTS))).toEqual([
      [2, 4, 6],
    ]);
  });

  it('counts row by row when there are more than two rows', () => {
    const split = splitBlock(oddEven({ rows: '3', isSwapped: true }), LOTS);
    expect(onTheMap(split)).toEqual([
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ]);
  });

  it('keeps each side odd or even when a lot is on the map already', () => {
    const notOnMap = LOTS.filter(({ id }) => id !== 3);
    const split = splitBlock(oddEven(), notOnMap, LOTS);
    expect(onTheMap(split)).toEqual([
      [1, 5, 7],
      [2, 4, 6],
    ]);
    expect(split.lots.map(({ lot }) => lot?.id)).toEqual([1, 2, 4, 5, 6, 7]);
  });

  it('is not for the order of the lot list, where a name can be anything', () => {
    const split = splitBlock(oddEven({ numbering: 'list' }), LOTS);
    expect(onTheMap(split)).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
  });
});

const typed = (more: Partial<Block> = {}): Block =>
  block({ numbering: 'typed', blockName: 'Block 1', firstLotId: null, ...more });
const lotsOf = (split: ReturnType<typeof splitBlock>) => split.lots.map(({ lot }) => lot);

describe('numbering by block and lot number', () => {
  it('names new lots after the block', () => {
    const split = splitBlock(typed({ rows: '2', lotsInRow: '12' }), LOTS, LOTS);

    expect(split.lots).toHaveLength(24);
    expect(lotsOf(split).at(0)).toEqual({ id: null, name: 'Block 1, Lot 1' });
    expect(lotsOf(split).at(-1)).toEqual({ id: null, name: 'Block 1, Lot 24' });
  });

  it('uses the lots that are on the list, and goes past those that are on the map', () => {
    const list = LOTS.slice(0, 3);
    const notOnMap = list.filter(({ id }) => id !== 2);

    const split = splitBlock(
      typed({ blockName: ' block  5 ', rows: '1', lotsInRow: '4' }),
      notOnMap,
      list,
    );

    expect(lotsOf(split)).toEqual([
      { id: 1, name: 'Block 5, Lot 1' },
      { id: 3, name: 'Block 5, Lot 3' },
      { id: null, name: 'block 5, Lot 4' },
      { id: null, name: 'block 5, Lot 5' },
    ]);
  });

  it('numbers nothing until the block has a name', () => {
    expect(lotsOf(splitBlock(typed({ blockName: ' ' }), LOTS))).toEqual(
      Array.from({ length: 6 }, () => undefined),
    );
  });

  it.each(['', '0', '1.5', '10000'])('refuses %j as the first number', (firstNumber) => {
    const split = splitBlock(typed({ firstNumber }), LOTS);

    expect(split.lots).toEqual([]);
    expect(split.firstNumberProblem).toBe('Use a whole number from 1 to 9999.');
  });

  it('starts at the first lot that is not on the map', () => {
    expect(firstNumbering([{ id: 4, name: 'Block 5, Lot 12' }])).toEqual({
      numbering: 'typed',
      blockName: 'Block 5',
      firstNumber: '12',
      firstLotId: 4,
    });
    expect(firstNumbering([])).toMatchObject({ numbering: 'typed', blockName: '' });
    // Names it cannot count on from follow the list.
    expect(firstNumbering([{ id: 4, name: 'Clubhouse Unit A' }])).toMatchObject({
      numbering: 'list',
      firstLotId: 4,
    });
  });
});
