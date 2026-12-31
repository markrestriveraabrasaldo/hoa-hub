import type { Lot } from './draft.ts';
import type { MapLot, PolygonShape, Position, Shape } from './map-style.ts';

/** Four corners, the first one where the first lot goes. */
export type Outline = readonly [Position, Position, Position, Position];

export const MAX_ROWS = 10;
export const MAX_LOTS_IN_ROW = 100;
export const MAX_LOTS = 200;
const MAX_FIRST_NUMBER = 9999;
/** Leaves room for the number: the name of a lot has at most 100 characters. */
export const MAX_BLOCK_NAME = 80;

/**
 * How the numbers go on after the first row: along the next row the same way,
 * back the other way, or with the odd ones in one row and the even ones in the
 * other, for lots that stand back to back.
 */
export type NumberOrder = 'rows' | 'around' | 'oddEven';
/** A third row would be a second odd side. */
const MAX_ODD_EVEN_ROWS = 2;

/** A block that is outlined but not on the draft yet, as it is filled in. */
export interface Block {
  readonly outline: Outline;
  readonly rows: string;
  readonly lotsInRow: string;
  /** `typed` names them after the block. `list` follows the lot list, whatever the names on it are. */
  readonly numbering: 'typed' | 'list';
  readonly blockName: string;
  readonly firstNumber: string;
  /** The village or phase of the new lots. Nothing while none is picked. */
  readonly areaId: number | null;
  /** For `list`. Nothing when every lot is on the map. */
  readonly firstLotId: number | null;
  /** Each row starts from its other end. */
  readonly isTurned: boolean;
  readonly order: NumberOrder;
  /** For `oddEven`: the first number goes in the second row. */
  readonly isSwapped: boolean;
}

/** A lot by its name. A new one, which is not on the lot list yet, has no id. */
export interface BlockLotName {
  readonly id: number | null;
  readonly name: string;
}

export interface BlockLot {
  /** Nothing for a shape that has no lot left to link to. */
  readonly lot: BlockLotName | undefined;
  readonly shape: PolygonShape;
}

export interface SplitBlock {
  /** In the order of their numbers. Empty when something is wrong. */
  readonly lots: readonly BlockLot[];
  readonly rowsProblem: string | undefined;
  readonly lotsInRowProblem: string | undefined;
  readonly firstNumberProblem: string | undefined;
}

/** `Block 5, Lot 12` in its two parts. */
const NAME = /^(?<block>.+), Lot (?<number>\d{1,4})$/iu;

/** The block and the number in a lot's name. Nothing when it has another kind of name. */
export function partsOf(name: string | null): { blockName: string; number: number } | undefined {
  const parts = NAME.exec(name ?? '')?.groups;
  return parts?.['block'] === undefined
    ? undefined
    : { blockName: parts['block'], number: Number(parts['number']) };
}

/** Where the numbers start until the admin says otherwise: at the first lot that is not on the map. */
export function firstNumbering(
  notOnMap: readonly Lot[],
): Pick<Block, 'numbering' | 'blockName' | 'firstNumber' | 'firstLotId'> {
  const [first] = notOnMap;
  const parts = partsOf(first?.name ?? null);
  return {
    numbering: first === undefined || parts !== undefined ? 'typed' : 'list',
    blockName: parts?.blockName ?? '',
    firstNumber: String(parts?.number ?? 1),
    firstLotId: first?.id ?? null,
  };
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

/** Splits a block, and numbers it with lots that are not on the map. */
export function splitBlock(
  block: Block,
  notOnMap: readonly Lot[],
  lotList: readonly Lot[] = notOnMap,
): SplitBlock {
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
      firstNumberProblem: undefined,
    };
  }
  const firstNumber = wholeNumber(block.firstNumber, MAX_FIRST_NUMBER);
  if (block.numbering === 'typed' && firstNumber === undefined) {
    return {
      lots: [],
      rowsProblem: undefined,
      lotsInRowProblem: undefined,
      firstNumberProblem: `Use a whole number from 1 to ${String(MAX_FIRST_NUMBER)}.`,
    };
  }
  const shapes = shapesInOrder(block, rows, lotsInRow);
  const typedFrom = (start: number, step: number, count: number) =>
    lotsNamedAfter(
      block.blockName,
      { first: (firstNumber ?? 1) + start, step, count },
      notOnMap,
      lotList,
    );
  const lots =
    orderOf(block) === 'oddEven'
      ? oddAndEven(shapes, block.isSwapped, (start) => typedFrom(start, 2, lotsInRow))
      : link(
          shapes.flat(),
          block.numbering === 'typed'
            ? typedFrom(0, 1, total)
            : lotsFrom(block.firstLotId, notOnMap),
        );
  return {
    lots,
    rowsProblem: undefined,
    lotsInRowProblem: undefined,
    firstNumberProblem: undefined,
  };
}

/** The order that can be used. Without odd and even, a block is numbered row by row. */
export function orderOf(block: Block): NumberOrder {
  return block.order === 'oddEven' && whyNoOddEven(block) !== undefined ? 'rows' : block.order;
}

/** The lots on a list can have any name, so only typed numbers are surely odd or even. */
export function whyNoOddEven({ numbering, rows }: Block): string | undefined {
  if (numbering === 'list') {
    return 'Odd and even is for numbering by block and lot number.';
  }
  // Nothing is wrong while the number of rows is being typed.
  return (wholeNumber(rows, MAX_ROWS) ?? 1) > MAX_ODD_EVEN_ROWS
    ? 'Odd and even is for 1 or 2 rows.'
    : undefined;
}

function link(
  shapes: readonly PolygonShape[],
  lots: readonly (BlockLotName | undefined)[],
): BlockLot[] {
  return shapes.map((shape, index) => ({ lot: lots[index], shape }));
}

/** Every row counts on its own, by two. `numbersFrom` 0 has the first number, and from 1 the one after it. */
function oddAndEven(
  rows: readonly PolygonShape[][],
  isSwapped: boolean,
  numbersFrom: (first: number) => readonly BlockLotName[],
): BlockLot[] {
  const sides = rows.map((shapes, row) => {
    const first = (row === 1) === isSwapped ? 0 : 1;
    return { first, lots: link(shapes, numbersFrom(first)) };
  });
  // Across the block and back, so that they are in the order of the numbers.
  const [one, other] = sides.toSorted((a, b) => a.first - b.first).map(({ lots }) => lots);
  return (one ?? [])
    .flatMap((lot, index) => [lot, ...(other?.slice(index, index + 1) ?? [])])
    .toSorted(byNumber);
}

/** One side can be ahead of the other, past a lot that is on the map. */
function byNumber(a: BlockLot, b: BlockLot): number {
  const numberOf = ({ lot }: BlockLot) => partsOf(lot?.name ?? null)?.number ?? 0;
  return numberOf(a) - numberOf(b);
}

function lotsFrom(firstLotId: number | null, notOnMap: readonly Lot[]): readonly Lot[] {
  const first = notOnMap.findIndex(({ id }) => id === firstLotId);
  return first === -1 ? [] : notOnMap.slice(first);
}

/** This many lots of a block, counting up from the first number and past the lots that are on the map. */
export function lotsNamedAfter(
  blockName: string,
  { first, step, count }: { first: number; step: number; count: number },
  notOnMap: readonly Lot[],
  lotList: readonly Lot[],
): BlockLotName[] {
  const block = blockName.trim().replaceAll(/\s+/gu, ' ');
  if (block === '') {
    return [];
  }
  const free = new Map(notOnMap.map((lot) => [lot.name.toLowerCase(), lot]));
  const listed = new Set(lotList.map(({ name }) => name.toLowerCase()));
  const named: BlockLotName[] = [];
  for (let number = first; named.length < count; number += step) {
    const name = `${block}, Lot ${String(number)}`;
    const known = free.get(name.toLowerCase());
    if (known !== undefined || !listed.has(name.toLowerCase())) {
      named.push(known ?? { id: null, name });
    }
  }
  return named;
}

function wholeNumber(text: string, max: number): number | undefined {
  const number = /^\d+$/u.test(text.trim()) ? Number(text) : 0;
  return number >= 1 && number <= max ? number : undefined;
}

function shapesInOrder(
  { outline, isTurned, order }: Block,
  rows: number,
  lotsInRow: number,
): PolygonShape[][] {
  const corners = cornersOf(alongTheLongSide(outline), rows, lotsInRow);
  return Array.from({ length: rows }, (_row, row) => {
    const lots = Array.from({ length: lotsInRow }, (_lot, lot) =>
      shapeAt(corners, row, lot),
    ).filter((shape) => shape !== undefined);
    const isBackwards = isTurned !== (order === 'around' && row % 2 === 1);
    return isBackwards ? lots.toReversed() : lots;
  });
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

export function between(from: Position, to: Position, part: number): Position {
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
