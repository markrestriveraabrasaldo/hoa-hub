import { describe, expect, it } from 'vitest';
import type { LineShape, PointShape, PolygonShape, Position } from './geometry.js';
import { RoadNetwork } from './road-network.js';

// On the equator a degree is as wide as it is high, so the tests can be drawn in metres.
const METRES_PER_DEGREE = 111_320;
const at = ([east, north]: Position): Position => [
  east / METRES_PER_DEGREE,
  north / METRES_PER_DEGREE,
];
const road = (...spots: Position[]): LineShape => ({
  type: 'LineString',
  coordinates: spots.map(at),
});
const pin = (east: number, north: number): PointShape => ({
  type: 'Point',
  coordinates: at([east, north]),
});
/** A lot of 10 by 20 metres, by its south-west corner. */
const lot = (east: number, north: number): PolygonShape => ({
  type: 'Polygon',
  coordinates: [
    [
      at([east, north]),
      at([east + 10, north]),
      at([east + 10, north + 20]),
      at([east, north + 20]),
      at([east, north]),
    ],
  ],
});
const inMetres = (line: LineShape | null) =>
  line?.coordinates.map((position) =>
    position.map((degrees) => Math.round(degrees * METRES_PER_DEGREE) + 0),
  );

/** A side road that ends this many metres before the main one. */
const withGap = (gap: number) =>
  new RoadNetwork([road([0, 0], [100, 0]), road([50, gap], [50, 80])]);

describe('RoadNetwork', () => {
  it('goes from the gate along the roads to the front of the lot', () => {
    // The avenue goes north from the gate, and the street east from the avenue.
    const network = new RoadNetwork([road([0, 0], [0, 100]), road([0, 100], [200, 100])]);

    expect(inMetres(network.route(pin(-5, 0), lot(100, 105)))).toEqual([
      [-5, 0],
      [0, 0],
      [0, 100],
      [105, 100],
      [105, 105],
    ]);
  });

  it('takes the shortest of two ways', () => {
    const network = new RoadNetwork([
      road([0, 0], [0, 100], [100, 100], [100, 0]),
      road([0, 0], [100, 0]),
    ]);

    expect(inMetres(network.route(pin(0, 0), pin(100, 10)))).toEqual([
      [0, 0],
      [100, 0],
      [100, 10],
    ]);
  });

  it('turns where two roads cross, also when neither has a corner there', () => {
    const network = new RoadNetwork([road([0, 50], [100, 50]), road([50, 0], [50, 100])]);

    expect(inMetres(network.route(pin(0, 50), pin(50, 95)))).toEqual([
      [0, 50],
      [50, 50],
      [50, 95],
    ]);
  });

  it('joins a road that ends just before another one', () => {
    expect(inMetres(withGap(4).route(pin(0, 0), pin(50, 80)))).toEqual([
      [0, 0],
      [50, 0],
      [50, 4],
      [50, 80],
    ]);
    expect(withGap(6).route(pin(0, 0), pin(50, 80))).toBeNull();
  });

  it('stays on one road when the gate and the lot are both on it', () => {
    const network = new RoadNetwork([road([0, 0], [100, 0]), road([50, -50], [50, 50])]);

    expect(inMetres(network.route(pin(80, 0), pin(20, 0)))).toEqual([
      [80, 0],
      [20, 0],
    ]);
  });

  it('has no route without roads, on roads that do not connect, or far from any road', () => {
    const apart = [road([0, 0], [100, 0]), road([0, 60], [100, 60])];

    expect(new RoadNetwork([]).route(pin(0, 0), lot(50, 5))).toBeNull();
    expect(new RoadNetwork(apart).route(pin(0, 0), lot(50, 65))).toBeNull();
    expect(new RoadNetwork(apart).route(pin(0, 0), lot(50, -80))).toBeNull();
    expect(new RoadNetwork(apart).route(pin(0, -60), lot(50, 5))).toBeNull();
  });

  it('points straight at the lot when there is no route', () => {
    expect(inMetres(new RoadNetwork([]).straight(pin(0, 0), lot(100, -10)))).toEqual([
      [0, 0],
      [100, 0],
    ]);
  });

  it('finds the way through a large subdivision in little time', () => {
    const streets = Array.from({ length: 60 }, (_, index) => [
      road([0, index * 50], [3000, index * 50]),
      road([index * 50, 0], [index * 50, 3000]),
    ]).flat();
    const started = performance.now();
    const route = new RoadNetwork(streets).route(pin(0, 0), pin(2950, 2950));

    expect(inMetres(route)?.at(-1)).toEqual([2950, 2950]);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
