import type { Lot } from './draft.ts';
import { type PolygonShape, type Position, positionsOf, type Shape } from './map-style.ts';
import {
  between,
  type BlockLotName,
  lotsNamedAfter,
  type Outline,
  partsOf,
  toOutline,
} from './split-block.ts';

/** A free side of a lot, where its copy can go. */
export interface CopySpot {
  /** Which side of the lot. A copy keeps the order of the sides, so one can go on the same way. */
  readonly side: number;
  /** Where that side is, as on a compass. */
  readonly name: string;
  readonly middle: Position;
  readonly shape: PolygonShape;
}

const SIDES = [0, 1, 2, 3] as const;
const COMPASS = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
] as const;
/** A corner this near one that is there already joins it, as a part of the shorter side. */
const JOINS_WITHIN = 0.15;
/** Where a copy is looked at to see if something is there. Its edge may touch another lot. */
const PROBES = [0.1, 0.3, 0.5, 0.7, 0.9] as const;

/** The free sides of a lot with four corners. Nothing for any other shape. */
export function copySpots(lot: Shape, others: readonly Shape[]): CopySpot[] {
  const outline = toOutline(lot);
  if (outline === undefined) {
    return [];
  }
  return SIDES.flatMap((side) => {
    const plain = copyOver(outline, side);
    const joined = join(plain, side, others);
    const copy = toOutline(toShape(joined)) === undefined ? plain : joined;
    return others.some((other) => isOn(copy, other))
      ? []
      : [
          {
            side,
            name: directionOf(middleOf(outline), middleOf(copy)),
            middle: middleOf(copy),
            shape: toShape(copy),
          },
        ];
  });
}

/** The lot as it lands on the other side of one of its own sides. They share that side exactly. */
function copyOver(outline: Outline, side: number): Outline {
  const at = (index: number) => cornerAt(outline, side + index);
  // The two sides that lead there can differ a little, so the copy takes the middle of them.
  const [one, other] = [minus(at(0), at(3)), minus(at(1), at(2))];
  const way: Position = [(one[0] + other[0]) / 2, (one[1] + other[1]) / 2];
  const placed = [plus(at(0), way), plus(at(1), way), at(1), at(0)] as const;
  return inOrder(placed, side);
}

/** The two far corners go exactly on corners that are there already, as when one draws. */
function join(copy: Outline, side: number, others: readonly Shape[]): Outline {
  const at = (index: number) => cornerAt(copy, side + index);
  const reach = JOINS_WITHIN * Math.min(length(at(0), at(1)), length(at(1), at(2)));
  const corners = others.flatMap((other) => (other.type === 'Polygon' ? positionsOf(other) : []));
  const near = (corner: Position) => {
    const [nearest] = corners
      .map((there) => ({ there, distance: length(corner, there) }))
      .filter(({ distance }) => distance < reach)
      .toSorted((a, b) => a.distance - b.distance);
    return nearest?.there ?? corner;
  };
  return inOrder([near(at(0)), near(at(1)), at(2), at(3)], side);
}

/** Corners that are counted from one side, counted from the first side again. */
function inOrder(corners: Outline, side: number): Outline {
  const at = (index: number) => cornerAt(corners, index - side + SIDES.length);
  return [at(0), at(1), at(2), at(3)];
}

function cornerAt(outline: Outline, index: number): Position {
  return outline[SIDES[index % SIDES.length] ?? 0];
}

/** Whether another lot is where the copy would go. */
function isOn(copy: Outline, other: Shape): boolean {
  if (other.type === 'Polygon') {
    const ring = other.coordinates[0] ?? [];
    const isThere = PROBES.some((across) =>
      PROBES.some((down) => isInside(pointIn(copy, across, down), ring)),
    );
    if (isThere) {
      return true;
    }
  }
  // A lot or pin that is smaller than the space between those points.
  const [first, last] = [PROBES[0], 0.9];
  const inner = [
    pointIn(copy, first, first),
    pointIn(copy, last, first),
    pointIn(copy, last, last),
    pointIn(copy, first, last),
  ];
  return positionsOf(other).some((position) => isInside(position, inner));
}

function pointIn([a, b, c, d]: Outline, across: number, down: number): Position {
  return between(between(a, b, across), between(d, c, across), down);
}

/** Counts how often a line from the point to the east crosses the ring. */
function isInside([x, y]: Position, ring: readonly Position[]): boolean {
  const crossings = ring.filter((from, index) => {
    const to = ring[(index + 1) % ring.length] ?? from;
    return (
      from[1] > y !== to[1] > y &&
      x < ((to[0] - from[0]) * (y - from[1])) / (to[1] - from[1]) + from[0]
    );
  });
  return crossings.length % 2 === 1;
}

function directionOf(from: Position, to: Position): string {
  const [east, north] = minus(to, from);
  const turn = Math.atan2(east * squeezeAt(from), north) / (2 * Math.PI);
  const index = Math.round(turn * COMPASS.length + COMPASS.length) % COMPASS.length;
  return COMPASS[index] ?? COMPASS[0];
}

function middleOf(outline: Outline): Position {
  return pointIn(outline, 0.5, 0.5);
}

function plus(a: Position, b: Position): Position {
  return [a[0] + b[0], a[1] + b[1]];
}

function minus(a: Position, b: Position): Position {
  return [a[0] - b[0], a[1] - b[1]];
}

function length(from: Position, to: Position): number {
  const [east, north] = minus(to, from);
  return Math.hypot(east * squeezeAt(from), north);
}

/** A degree of longitude is shorter than one of latitude. */
function squeezeAt([, latitude]: Position): number {
  return Math.cos((latitude * Math.PI) / 180);
}

/** To about a centimetre, which is what the backend keeps. */
function toShape(outline: Outline): PolygonShape {
  const corners = outline.map(([longitude, latitude]): Position => [
    Number(longitude.toFixed(7)),
    Number(latitude.toFixed(7)),
  ]);
  return { type: 'Polygon', coordinates: [[...corners, ...corners.slice(0, 1)]] };
}

/**
 * The lot that comes after this one: the next number of its block that is not
 * on the map, also when it is not on the lot list yet. A lot whose name has no
 * block and number is followed by the next one on the lot list.
 */
export function lotAfter(
  name: string | null,
  /** 2 stays on the odd or the even side. */
  step: 1 | 2,
  notOnMap: readonly Lot[],
  lots: readonly Lot[],
): BlockLotName | undefined {
  const parts = partsOf(name);
  if (parts !== undefined) {
    const { blockName, number } = parts;
    return lotsNamedAfter(blockName, { first: number + step, step, count: 1 }, notOnMap, lots)[0];
  }
  const from = lots.findIndex((lot) => lot.name === name);
  const free = new Set(notOnMap.map(({ id }) => id));
  return from === -1 ? undefined : lots.slice(from + 1).find(({ id }) => free.has(id));
}
