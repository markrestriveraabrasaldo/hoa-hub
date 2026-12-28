import type { Corners } from './draft.ts';
import type { Position } from './map-style.ts';

/**
 * Where the plan image lies on the map. It is only moved, resized and turned,
 * so it keeps its own proportions. All of it is worked out on the flat map
 * that is on the screen (Mercator), or a turned plan would get out of shape.
 */

/** West, south, east and north. */
export type Area = readonly [west: number, south: number, east: number, north: number];

interface Dot {
  readonly x: number;
  readonly y: number;
}

/** How much of the view a new plan takes up. */
const SHARE_OF_VIEW = 0.8;
/** A plan cannot shrink away: about 10 metres from corner to corner. */
const SMALLEST = 0.0001;
const TO_DEGREES = 180 / Math.PI;

function toFlat([longitude, latitude]: Position): Dot {
  return {
    x: longitude,
    // Upwards, as latitude is.
    y: Math.log(Math.tan(Math.PI / 4 + latitude / TO_DEGREES / 2)) * TO_DEGREES,
  };
}

function toPosition({ x, y }: Dot): Position {
  const latitude = (2 * Math.atan(Math.exp(y / TO_DEGREES)) - Math.PI / 2) * TO_DEGREES;
  // To about a centimetre, which is what the backend keeps.
  return [Number(x.toFixed(7)), Number(latitude.toFixed(7))];
}

const middleOf = (one: Dot, other: Dot): Dot => ({
  x: (one.x + other.x) / 2,
  y: (one.y + other.y) / 2,
});

function mapCorners(corners: Corners, change: (dot: Dot) => Dot): Corners {
  const [a, b, c, d] = corners;
  const changed = (corner: Position) => toPosition(change(toFlat(corner)));
  return [changed(a), changed(b), changed(c), changed(d)];
}

/** A picture of this size upright in the middle of the view. */
export function placeInView(
  [west, south, east, north]: Area,
  { width, height }: { readonly width: number; readonly height: number },
): Corners {
  const low = toFlat([west, south]);
  const high = toFlat([east, north]);
  const middle = middleOf(low, high);
  const scale = SHARE_OF_VIEW * Math.min((high.x - low.x) / width, (high.y - low.y) / height);
  const [right, up] = [(width * scale) / 2, (height * scale) / 2];
  return [
    toPosition({ x: middle.x - right, y: middle.y + up }),
    toPosition({ x: middle.x + right, y: middle.y + up }),
    toPosition({ x: middle.x + right, y: middle.y - up }),
    toPosition({ x: middle.x - right, y: middle.y - up }),
  ];
}

export function middleOfPlan([topLeft, , bottomRight]: Corners): Position {
  return toPosition(middleOf(toFlat(topLeft), toFlat(bottomRight)));
}

/** Where the handle that turns the plan is: the middle of its top edge. */
export function topOfPlan([topLeft, topRight]: Corners): Position {
  return toPosition(middleOf(toFlat(topLeft), toFlat(topRight)));
}

/** The plan with its middle here. */
export function moveTo(corners: Corners, position: Position): Corners {
  const from = toFlat(middleOfPlan(corners));
  const to = toFlat(position);
  return mapCorners(corners, ({ x, y }) => ({ x: x + to.x - from.x, y: y + to.y - from.y }));
}

/** The plan with this corner pulled towards here. The corner across from it stays where it is. */
export function resizeTo(corners: Corners, corner: 0 | 1 | 2 | 3, position: Position): Corners {
  const pulled = toFlat(corners[corner]);
  const across: Record<typeof corner, 0 | 1 | 2 | 3> = { 0: 2, 1: 3, 2: 0, 3: 1 };
  const fixed = toFlat(corners[across[corner]]);
  const to = toFlat(position);
  const [dx, dy] = [pulled.x - fixed.x, pulled.y - fixed.y];
  const length = Math.hypot(dx, dy);
  // As far as the pointer went along the line between the two corners.
  const along = ((to.x - fixed.x) * dx + (to.y - fixed.y) * dy) / length;
  const scale = Math.max(along, SMALLEST) / length;
  return mapCorners(corners, ({ x, y }) => ({
    x: fixed.x + (x - fixed.x) * scale,
    y: fixed.y + (y - fixed.y) * scale,
  }));
}

/** The plan turned around its middle, so that its top points here. */
export function turnTo(corners: Corners, position: Position): Corners {
  const middle = toFlat(middleOfPlan(corners));
  const top = toFlat(topOfPlan(corners));
  const to = toFlat(position);
  const angle =
    Math.atan2(to.y - middle.y, to.x - middle.x) - Math.atan2(top.y - middle.y, top.x - middle.x);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return mapCorners(corners, ({ x, y }) => ({
    x: middle.x + (x - middle.x) * cos - (y - middle.y) * sin,
    y: middle.y + (x - middle.x) * sin + (y - middle.y) * cos,
  }));
}
