import type { Lot } from './draft.ts';
import type { MapLot, PolygonShape, Position, Shape } from './map-style.ts';

/** Four corners, the first one where the first lot goes. */
export type Outline = readonly [Position, Position, Position, Position];

export const MAX_ROWS = 10;
export const MAX_LOTS_IN_ROW = 100;
export const MAX_LOTS = 200;

/** A block that is outlined but not on the draft yet, as it is filled in. */
export interface Block {
  readonly outline: Outline;
  readonly rows: string;
  readonly lotsInRow: string;
  /** Nothing when every lot is on the map. */
  readonly firstLotId: number | null;
  /** Each row starts from its other end. */
  readonly isTurned: boolean;
  /** Every second row goes back the other way. */
  readonly goesAround: boolean;
}

export interface BlockLot {
  /** Nothing for a shape that has no lot left to link to. */
  readonly lot: Lot | undefined;
  readonly shape: PolygonShape;
}

export interface SplitBlock {
  /** In the order of their numbers. Empty when something is wrong. */
  readonly lots: readonly BlockLot[];
  readonly rowsProblem: string | undefined;
  readonly lotsInRowProblem: string | undefined;
}

/** The outline a block can be split in, or nothing when it is not usable. */
export function toOutline(shape: Shape): Outline | undefined {
  if (shape.type !== 'Polygon') {
    return undefined;
  }
  // The last position of a ring is the first one again.
  const [a, b, c, d, ...more] = shape.coordinates[0]?.slice(0, -1) ?? [];
  if (a === undefined || b === undefined || c === undefined || d === undefined || more.length > 0) {
    return undefined;
  }
  // Going around it, each corner turns the same way. Otherwise it crosses itself or has a dent.
  const turns = [turnAt(a, b, c), turnAt(b, c, d), turnAt(c, d, a), turnAt(d, a, b)];
  const isUsable = turns.every((turn) => turn > 0) || turns.every((turn) => turn < 0);
  return isUsable ? [a, b, c, d] : undefined;
}

function turnAt(before: Position, corner: Position, after: Position): number {
  return (
    (corner[0] - before[0]) * (after[1] - corner[1]) -
    (corner[1] - before[1]) * (after[0] - corner[0])
  );
}

/** Splits a block, and numbers it with the lots that are not on the map, in the order of the lot list. */
export function splitBlock(block: Block, notOnMap: readonly Lot[]): SplitBlock {
  const rows = wholeNumber(block.rows, MAX_ROWS);
  const lotsInRow = wholeNumber(block.lotsInRow, MAX_LOTS_IN_ROW);
  const total = (rows ?? 0) * (lotsInRow ?? 0);
  if (rows === undefined || lotsInRow === undefined || total > MAX_LOTS) {
    return {
      lots: [],
      rowsProblem:
        rows === undefined ? `Use a whole number from 1 to ${String(MAX_ROWS)}.` : undefined,
      lotsInRowProblem:
        lotsInRow === undefined
          ? `Use a whole number from 1 to ${String(MAX_LOTS_IN_ROW)}.`
          : total > MAX_LOTS
            ? `This makes ${String(total)} lots. Split up to ${String(MAX_LOTS)} at once.`
            : undefined,
    };
  }
  const first = notOnMap.findIndex(({ id }) => id === block.firstLotId);
  const next = first === -1 ? [] : notOnMap.slice(first);
  return {
    lots: shapesInOrder(block, rows, lotsInRow).map((shape, index) => ({
      lot: next[index],
      shape,
    })),
    rowsProblem: undefined,
    lotsInRowProblem: undefined,
  };
}

function wholeNumber(text: string, max: number): number | undefined {
  const number = /^\d+$/u.test(text.trim()) ? Number(text) : 0;
  return number >= 1 && number <= max ? number : undefined;
}

function shapesInOrder(
  { outline, isTurned, goesAround }: Block,
  rows: number,
  lotsInRow: number,
): PolygonShape[] {
  const corners = cornersOf(alongTheLongSide(outline), rows, lotsInRow);
  return Array.from({ length: rows }, (_row, row) => {
    const lots = Array.from({ length: lotsInRow }, (_lot, lot) =>
      shapeAt(corners, row, lot),
    ).filter((shape) => shape !== undefined);
    const isBackwards = isTurned !== (goesAround && row % 2 === 1);
    return isBackwards ? lots.toReversed() : lots;
  }).flat();
}

/** The outline from the same first corner, the way around that starts with its longer side. */
function alongTheLongSide([a, b, c, d]: Outline): Outline {
  return length(a, b) + length(d, c) >= length(a, d) + length(b, c) ? [a, b, c, d] : [a, d, c, b];
}

function length(from: Position, to: Position): number {
  // A degree of longitude is shorter than one of latitude.
  const squeeze = Math.cos((from[1] * Math.PI) / 180);
  return Math.hypot((to[0] - from[0]) * squeeze, to[1] - from[1]);
}

/**
 * The corners of all lots, row by row. Neighbours take theirs from here, so
 * they share them exactly.
 */
function cornersOf([a, b, c, d]: Outline, rows: number, lotsInRow: number): Position[][] {
  return Array.from({ length: rows + 1 }, (_row, row) => {
    const start = between(a, d, row / rows);
    const end = between(b, c, row / rows);
    return Array.from({ length: lotsInRow + 1 }, (_lot, lot) =>
      rounded(between(start, end, lot / lotsInRow)),
    );
  });
}

function between(from: Position, to: Position, part: number): Position {
  return [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
}

/** To about a centimetre, which is what the backend keeps. */
function rounded([longitude, latitude]: Position): Position {
  return [Number(longitude.toFixed(7)), Number(latitude.toFixed(7))];
}

function shapeAt(
  corners: readonly Position[][],
  row: number,
  lot: number,
): PolygonShape | undefined {
  const [near, far] = [corners[row], corners[row + 1]];
  const [a, b, c, d] = [near?.[lot], near?.[lot + 1], far?.[lot + 1], far?.[lot]];
  return a === undefined || b === undefined || c === undefined || d === undefined
    ? undefined
    : { type: 'Polygon', coordinates: [[a, b, c, d, a]] };
}

/** The block on the map before it is added: its numbered lots, or only its outline. */
export function toPreview({ outline }: Block, { lots }: SplitBlock): MapLot[] {
  return lots.length === 0
    ? [
        {
          id: 'preview',
          name: '',
          shape: { type: 'Polygon', coordinates: [[...outline, outline[0]]] },
          mark: 'selected',
        },
      ]
    : lots.map(({ lot, shape }, index) => ({
        id: `preview-${String(index)}`,
        name: lot?.name ?? '',
        shape,
        mark: lot === undefined ? 'problem' : 'selected',
      }));
}
