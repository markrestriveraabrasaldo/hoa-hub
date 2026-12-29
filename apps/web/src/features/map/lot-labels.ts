import type { MapLot, PointShape, ShapeId } from './map-style.ts';

/** A block's name, and where on the map it goes. */
export interface BlockLabel {
  readonly id: number;
  readonly name: string;
  readonly shape: PointShape;
}

/** A block's name just outside its lots, where it covers no lot number. */
export interface BlockEndLabel extends BlockLabel {
  /** The side of the text that touches the block. */
  readonly anchor: 'top' | 'bottom' | 'left' | 'right';
  /** Where there is no room for all, the name with the lowest number stays. */
  readonly order: 0 | 1;
}

type Position = PointShape['coordinates'];

const METERS_IN_A_DEGREE = 111_320;
/** The corners this close to the end of a block are its last lots. */
const END_METERS = 6;
/** About how far a name reaches to each side and away from its block, when the numbers appear. */
const NAME_REACH_METERS = { side: 9, away: 3.5 };
/** A shorter block has its name at one end only. */
const LONG_BLOCK_METERS = 45;
/** Closer to the lots of another block, a second name would look like the name of that block. */
const CLEAR_METERS = 9;

/** "Block 5, Lot 12" or "B5 L12": what comes before the lot is its block. */
const BLOCK_AND_LOT =
  /^(?<block>.*\b(?:block|blk\.?|b)\s*\w+)[\s,]+(?:lot|l)\.?\s*(?<lot>\d\w*)$/iu;

/**
 * Labels like a printed site plan: only the number on each lot, and a block's
 * name in the middle of the block, or at its ends once the numbers show. HOAs type the names of their lots,
 * so a name that does not start with a block stays whole.
 */
export function labelLots(lots: readonly MapLot[]): {
  readonly lotLabels: ReadonlyMap<ShapeId, string>;
  readonly blockLabels: readonly BlockLabel[];
  readonly blockEndLabels: readonly BlockEndLabel[];
} {
  const lotLabels = new Map<ShapeId, string>();
  const blocks = new Map<string, Position[]>();
  for (const { id, name, shape } of lots) {
    const { block, lot } = BLOCK_AND_LOT.exec(name.trim())?.groups ?? {};
    lotLabels.set(id, lot ?? name);
    if (block !== undefined) {
      const corners = shape.type === 'Point' ? [shape.coordinates] : shape.coordinates.flat();
      const known = blocks.get(block);
      if (known === undefined) {
        blocks.set(block, corners);
      } else {
        known.push(...corners);
      }
    }
  }
  const blockLabels = [...blocks].map(([name, corners], index) => ({
    id: index + 1,
    name,
    shape: { type: 'Point' as const, coordinates: middleOf(corners) },
  }));
  const blockEndLabels = [...blocks]
    .flatMap(([name]) => endsOf(name, blocks))
    .map((end, index) => ({ ...end, id: blockLabels.length + index + 1 }));
  return { lotLabels, blockLabels, blockEndLabels };
}

/** The ends of a block along its longest direction, the one with the most room first. */
function endsOf(
  name: string,
  blocks: ReadonlyMap<string, readonly Position[]>,
): Omit<BlockEndLabel, 'id'>[] {
  const corners = blocks.get(name) ?? [];
  const others = [...blocks].filter(([other]) => other !== name).map(([, points]) => points);
  const middle = average(corners);
  const eastMeters = METERS_IN_A_DEGREE * Math.cos((middle[1] * Math.PI) / 180);
  const toMeters = ([longitude, latitude]: Position): Position => [
    (longitude - middle[0]) * eastMeters,
    (latitude - middle[1]) * METERS_IN_A_DEGREE,
  ];
  const own = corners.map((corner) => toMeters(corner));
  const direction = longestDirection(own);
  const [first, second] = [direction, direction + Math.PI]
    .map((angle) => {
      const { point, anchor, away } = endToward(angle, own);
      const nameAt: Position = [
        middle[0] + (point[0] + away[0] * NAME_REACH_METERS.side) / eastMeters,
        middle[1] + (point[1] + away[1] * NAME_REACH_METERS.away) / METERS_IN_A_DEGREE,
      ];
      return { point, anchor, room: roomAround(nameAt, others, eastMeters) };
    })
    .toSorted((a, b) => b.room - a.room);
  if (first === undefined || second === undefined) {
    return [];
  }
  const length = Math.hypot(first.point[0] - second.point[0], first.point[1] - second.point[1]);
  const hasSecond = length > LONG_BLOCK_METERS && second.room > CLEAR_METERS;
  return (hasSecond ? [first, second] : [first]).map(({ point, anchor }, index) => ({
    name,
    anchor,
    order: index === 0 ? 0 : 1,
    shape: {
      type: 'Point',
      coordinates: [middle[0] + point[0] / eastMeters, middle[1] + point[1] / METERS_IN_A_DEGREE],
    },
  }));
}

/** The angle along which points around zero are spread the widest. */
function longestDirection(points: readonly Position[]): number {
  let [xx, xy, yy] = [0, 0, 0];
  for (const [x, y] of points) {
    xx += x * x;
    xy += x * y;
    yy += y * y;
  }
  return Math.atan2(2 * xy, xx - yy) / 2;
}

/** Where a block ends in a direction, and the side of a name that goes there. */
function endToward(angle: number, points: readonly Position[]) {
  const [east, north] = [Math.cos(angle), Math.sin(angle)];
  const along = ([x, y]: Position) => x * east + y * north;
  const farthest = Math.max(...points.map((point) => along(point)));
  const last = points.filter((point) => along(point) > farthest - END_METERS);
  const [x, y] = average(last);
  const xs = last.map((point) => point[0]);
  const ys = last.map((point) => point[1]);
  if (Math.abs(north) > Math.abs(east)) {
    return north > 0
      ? { point: [x, Math.max(...ys)] as const, anchor: 'bottom' as const, away: [0, 1] as const }
      : { point: [x, Math.min(...ys)] as const, anchor: 'top' as const, away: [0, -1] as const };
  }
  return east > 0
    ? { point: [Math.max(...xs), y] as const, anchor: 'left' as const, away: [1, 0] as const }
    : { point: [Math.min(...xs), y] as const, anchor: 'right' as const, away: [-1, 0] as const };
}

/** How far a name is from the lots of the other blocks, in meters. */
function roomAround(
  [longitude, latitude]: Position,
  others: readonly (readonly Position[])[],
  eastMeters: number,
): number {
  let room = Infinity;
  for (const corners of others) {
    for (const corner of corners) {
      const up = Math.abs(corner[1] - latitude) * METERS_IN_A_DEGREE;
      // Most corners are far away, and there can be thousands of them.
      if (up < room) {
        const side = Math.abs(corner[0] - longitude) * eastMeters - NAME_REACH_METERS.side;
        room = Math.min(room, Math.hypot(Math.max(0, side), up));
      }
    }
  }
  return room;
}

function average(positions: readonly Position[]): Position {
  return [
    positions.reduce((sum, [x]) => sum + x, 0) / positions.length,
    positions.reduce((sum, [, y]) => sum + y, 0) / positions.length,
  ];
}

/** The corner nearest to the middle, so that the name of a bent block is still on the block. */
function middleOf(corners: readonly Position[]): Position {
  const middle = average(corners);
  const distance = ([longitude, latitude]: Position) =>
    Math.hypot(longitude - middle[0], latitude - middle[1]);
  return corners.reduce((nearest, corner) =>
    distance(corner) < distance(nearest) ? corner : nearest,
  );
}
