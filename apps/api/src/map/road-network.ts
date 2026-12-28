import type { LineShape, PointShape, PolygonShape, Position } from './geometry.js';

/** Metres east and north of a point on the map. Flat is close enough for one subdivision. */
interface Spot {
  readonly x: number;
  readonly y: number;
}

interface Segment {
  readonly start: Spot;
  readonly end: Spot;
  /** Where another road meets it, its own ends included, in order from `start`. */
  readonly stops: readonly Stop[];
}

/** A place where one can turn: the end of a road, a bend or a crossing. */
interface Junction {
  readonly spot: Spot;
  readonly links: { readonly to: Junction; readonly metres: number }[];
}

interface Stop {
  /** How far along the segment, from 0 to 1. */
  readonly along: number;
  readonly junction: Junction;
}

/** The point of the roads that is nearest to a gate or a lot. */
interface Entry {
  readonly segment: Segment;
  readonly along: number;
  readonly spot: Spot;
}

/** A road that ends this near to another one meets it. Few people draw them to the exact point. */
const MEETS_WITHIN_METRES = 5;
/** A gate or a lot further than this from every road is not on a road. */
const REACH_METRES = 50;
/** Nearest roads that differ less than this are equally near. */
const SAME_METRES = 0.5;
const METRES_PER_DEGREE = 111_320;

/**
 * An HOA's own roads as a network to find the way in (design Decision 8).
 * Roads connect where they cross, and where one ends on or close to another.
 */
export class RoadNetwork {
  private readonly segments: readonly Segment[];
  private readonly origin: Position;
  private readonly metresPerLongitude: number;

  constructor(roads: readonly LineShape[]) {
    this.origin = roads[0]?.coordinates[0] ?? [0, 0];
    this.metresPerLongitude = METRES_PER_DEGREE * Math.cos((this.origin[1] * Math.PI) / 180);
    this.segments = connect(
      roads.map(({ coordinates }) => coordinates.map((position) => this.spotAt(position))),
    );
  }

  /** The shortest way along the roads, from the gate to the edge of the lot. Nothing when no road leads there. */
  route(gate: PointShape, lot: PointShape | PolygonShape): LineShape | null {
    const from = this.spotAt(gate.coordinates);
    const outline = this.outlineOf(lot);
    const start = this.nearest([from], from);
    const end = this.nearest(outline, middleOf(outline));
    const way = start === undefined || end === undefined ? undefined : shortestWay(start, end);
    if (way === undefined || end === undefined) {
      return null;
    }
    return this.lineOf([from, ...way, edgeOf(outline, end.spot)]);
  }

  /** Straight from the gate to the edge of the lot, for when there is no route. */
  straight(gate: PointShape, lot: PointShape | PolygonShape): LineShape {
    const from = this.spotAt(gate.coordinates);
    return this.lineOf([from, edgeOf(this.outlineOf(lot), from)]);
  }

  /** The point of the roads nearest to this outline. Where a road runs along it, the point next to its middle. */
  private nearest(outline: readonly Spot[], middle: Spot): Entry | undefined {
    let best:
      { readonly entry: Entry; readonly away: number; readonly fromMiddle: number } | undefined;
    for (const segment of this.segments) {
      const away = distanceBetween(outline, segment);
      if (away <= REACH_METRES && (best === undefined || away < best.away + SAME_METRES)) {
        const along = alongOf(middle, segment);
        const spot = spotOn(segment, along);
        const fromMiddle = metresBetween(spot, middle);
        if (best === undefined || away < best.away - SAME_METRES || fromMiddle < best.fromMiddle) {
          best = { entry: { segment, along, spot }, away, fromMiddle };
        }
      }
    }
    return best?.entry;
  }

  private outlineOf(lot: PointShape | PolygonShape): readonly Spot[] {
    const corners = lot.type === 'Point' ? [lot.coordinates] : (lot.coordinates[0] ?? []);
    return corners.map((position) => this.spotAt(position));
  }

  private spotAt([longitude, latitude]: Position): Spot {
    return {
      x: (longitude - this.origin[0]) * this.metresPerLongitude,
      y: (latitude - this.origin[1]) * METRES_PER_DEGREE,
    };
  }

  private lineOf(spots: readonly Spot[]): LineShape {
    return {
      type: 'LineString',
      coordinates: spots
        .filter((spot, index) => {
          const before = spots[index - 1];
          return before === undefined || metresBetween(before, spot) > 0.01;
        })
        .map(({ x, y }) => [
          // To about a centimetre, like the shapes themselves.
          Number((this.origin[0] + x / this.metresPerLongitude).toFixed(7)),
          Number((this.origin[1] + y / METRES_PER_DEGREE).toFixed(7)),
        ]),
    };
  }
}

/** Cuts the roads where they meet, and links each junction to the next ones. */
function connect(roads: readonly (readonly Spot[])[]): Segment[] {
  const junctions = new Map<string, Junction>();
  const junctionAt = (spot: Spot): Junction => {
    // Roads that were snapped together share their corners, to the centimetre.
    const key = `${spot.x.toFixed(2)},${spot.y.toFixed(2)}`;
    const known = junctions.get(key) ?? { spot, links: [] };
    junctions.set(key, known);
    return known;
  };
  const segments = roads
    .flatMap((road) =>
      road.slice(1).map((end, index) => {
        const start = road[index] ?? end;
        const stops: Stop[] = [
          { along: 0, junction: junctionAt(start) },
          { along: 1, junction: junctionAt(end) },
        ];
        return { start, end, stops };
      }),
    )
    .toSorted((one, other) => westOf(one) - westOf(other));

  for (const [index, one] of segments.entries()) {
    // From west to east, so that only those that can touch are compared.
    for (const other of segments.slice(index + 1)) {
      if (westOf(other) > Math.max(one.start.x, one.end.x)) {
        break;
      }
      const crossing = crossingOf(one, other);
      if (crossing !== undefined) {
        const junction = junctionAt(spotOn(one, crossing.alongOne));
        one.stops.push({ along: crossing.alongOne, junction });
        other.stops.push({ along: crossing.alongOther, junction });
      }
    }
  }
  for (const end of roads.flatMap((road) => [road[0], road.at(-1)])) {
    for (const segment of end === undefined ? [] : segments) {
      const along = end === undefined ? 0 : alongOf(end, segment);
      const spot = spotOn(segment, along);
      if (end !== undefined && metresBetween(end, spot) <= MEETS_WITHIN_METRES) {
        const junction = junctionAt(spot);
        segment.stops.push({ along, junction });
        link(junctionAt(end), junction);
      }
    }
  }
  for (const { stops } of segments) {
    stops.sort((one, other) => one.along - other.along);
    for (const [index, { junction }] of stops.entries()) {
      const next = stops[index + 1];
      if (next !== undefined) {
        link(junction, next.junction);
      }
    }
  }
  return segments;
}

function link(one: Junction, other: Junction): void {
  if (one !== other) {
    const metres = metresBetween(one.spot, other.spot);
    one.links.push({ to: other, metres });
    other.links.push({ to: one, metres });
  }
}

/** Dijkstra's shortest path, with the start and the end somewhere along a road. */
function shortestWay(start: Entry, end: Entry): Spot[] | undefined {
  if (start.segment === end.segment) {
    return [start.spot, end.spot];
  }
  const reached = new Map<Junction, { metres: number; from: Junction | undefined }>();
  const waiting = new Set<Junction>();
  const reach = (junction: Junction, metres: number, from?: Junction) => {
    if (metres < (reached.get(junction)?.metres ?? Infinity)) {
      reached.set(junction, { metres, from });
      waiting.add(junction);
    }
  };
  for (const junction of besides(start)) {
    reach(junction, metresBetween(start.spot, junction.spot));
  }
  while (waiting.size > 0) {
    const [nearest] = [...waiting].toSorted(
      (one, other) => (reached.get(one)?.metres ?? 0) - (reached.get(other)?.metres ?? 0),
    );
    if (nearest === undefined) {
      break;
    }
    waiting.delete(nearest);
    for (const { to, metres } of nearest.links) {
      reach(to, (reached.get(nearest)?.metres ?? 0) + metres, nearest);
    }
  }

  const [last] = besides(end)
    .filter((junction) => reached.has(junction))
    .map((junction) => ({
      junction,
      metres: (reached.get(junction)?.metres ?? 0) + metresBetween(junction.spot, end.spot),
    }))
    .toSorted((one, other) => one.metres - other.metres);
  if (last === undefined) {
    return undefined;
  }
  const way = [end.spot];
  for (let at: Junction | undefined = last.junction; at !== undefined; at = reached.get(at)?.from) {
    way.unshift(at.spot);
  }
  return [start.spot, ...way];
}

/** The junctions right before and after a point on a road. */
function besides({ segment, along }: Entry): Junction[] {
  const before = segment.stops.findLast((stop) => stop.along <= along);
  const after = segment.stops.find((stop) => stop.along >= along);
  return [before, after].flatMap((stop) => (stop === undefined ? [] : [stop.junction]));
}

const westOf = ({ start, end }: Pick<Segment, 'start' | 'end'>) => Math.min(start.x, end.x);

const metresBetween = (one: Spot, other: Spot) => Math.hypot(one.x - other.x, one.y - other.y);

type Line = Pick<Segment, 'start' | 'end'>;

/** How far along the line the point nearest to this spot is, from 0 to 1. */
function alongOf({ x, y }: Spot, { start, end }: Line): number {
  const [east, north] = [end.x - start.x, end.y - start.y];
  const square = east ** 2 + north ** 2;
  return square === 0
    ? 0
    : Math.min(1, Math.max(0, ((x - start.x) * east + (y - start.y) * north) / square));
}

function spotOn({ start, end }: Line, along: number): Spot {
  return { x: start.x + (end.x - start.x) * along, y: start.y + (end.y - start.y) * along };
}

/** Where two lines cross, if they do. Lines that only touch count, and lines that run side by side do not. */
function crossingOf(
  one: Line,
  other: Line,
): { readonly alongOne: number; readonly alongOther: number } | undefined {
  const [a, b] = [one.end.x - one.start.x, one.end.y - one.start.y];
  const [c, d] = [other.end.x - other.start.x, other.end.y - other.start.y];
  const [e, f] = [other.start.x - one.start.x, other.start.y - one.start.y];
  const turn = a * d - b * c;
  if (turn === 0) {
    return undefined;
  }
  const alongOne = (e * d - f * c) / turn;
  const alongOther = (e * b - f * a) / turn;
  return [alongOne, alongOther].every((along) => along >= 0 && along <= 1)
    ? { alongOne, alongOther }
    : undefined;
}

/** The sides of an outline whose last corner repeats the first. A pin has one side with no length. */
function sidesOf(outline: readonly Spot[]): Line[] {
  const [first] = outline;
  return first === undefined
    ? []
    : outline.length === 1
      ? [{ start: first, end: first }]
      : outline.slice(1).map((end, index) => ({ start: outline[index] ?? end, end }));
}

function distanceBetween(outline: readonly Spot[], line: Line): number {
  return Math.min(
    ...sidesOf(outline).map((side) =>
      crossingOf(side, line) === undefined
        ? Math.min(
            metresToLine(side.start, line),
            metresToLine(side.end, line),
            metresToLine(line.start, side),
            metresToLine(line.end, side),
          )
        : 0,
    ),
  );
}

const metresToLine = (spot: Spot, line: Line) =>
  metresBetween(spot, spotOn(line, alongOf(spot, line)));

/** Halfway across an outline, from west to east and from south to north. */
function middleOf(outline: readonly Spot[]): Spot {
  const [eastings, northings] = [outline.map(({ x }) => x), outline.map(({ y }) => y)];
  return {
    x: (Math.min(...eastings) + Math.max(...eastings)) / 2,
    y: (Math.min(...northings) + Math.max(...northings)) / 2,
  };
}

/** Where someone who comes from this spot and heads for the middle reaches the outline. */
function edgeOf(outline: readonly Spot[], from: Spot): Spot {
  const middle = middleOf(outline);
  const path = { start: from, end: middle };
  const crossings = sidesOf(outline).flatMap((side) => crossingOf(path, side)?.alongOne ?? []);
  return crossings.length === 0 ? middle : spotOn(path, Math.min(...crossings));
}
