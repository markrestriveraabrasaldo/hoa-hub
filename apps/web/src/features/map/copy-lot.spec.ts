import { expect, it } from 'vitest';
import { copySpots, lotAfter } from './copy-lot.ts';
import type { PolygonShape, Position, Shape } from './map-style.ts';

const polygon = (...corners: Position[]): PolygonShape => ({
  type: 'Polygon',
  coordinates: [[...corners, ...corners.slice(0, 1)]],
});
/** A lot of 0.0001 by 0.0002 degrees, with its northwest corner here. */
const lotAt = (x: number, y: number) =>
  polygon([x, y], [x + 0.0001, y], [x + 0.0001, y - 0.0002], [x, y - 0.0002]);
const LOT = lotAt(120, 15);
const spotOn = (name: string, lot: Shape = LOT, others: readonly Shape[] = []) =>
  copySpots(lot, others).find((spot) => spot.name === name);
const cornersOf = (shape: PolygonShape | undefined) =>
  (shape?.coordinates[0] ?? []).slice(0, -1).map((corner) => corner.map((part) => part.toFixed(6)));

it('puts a copy on each side, with the same shape', () => {
  expect(copySpots(LOT, []).map(({ name }) => name)).toEqual(['north', 'east', 'south', 'west']);
  expect(cornersOf(spotOn('east')?.shape)).toEqual(cornersOf(lotAt(120.0001, 15)));
  expect(cornersOf(spotOn('south')?.shape)).toEqual(cornersOf(lotAt(120, 14.9998)));
});

it('keeps the same number for a side, so that copies go on the same way', () => {
  const east = spotOn('east');
  const next = copySpots(east?.shape ?? LOT, [LOT]);
  expect(next.find(({ name }) => name === 'east')?.side).toBe(east?.side);
});

it('shares the side exactly when the lot is slanted', () => {
  const slanted = polygon([120, 15], [120.0001, 15.00002], [120.00012, 14.9998], [120, 14.99979]);
  for (const { side, shape } of copySpots(slanted, [])) {
    const ring = slanted.coordinates[0] ?? [];
    const corners = shape.coordinates[0] ?? [];
    expect(corners).toContainEqual(ring[side]);
    expect(corners).toContainEqual(ring[side + 1]);
  }
});

it('offers no side where a lot or a pin is, and keeps one that only touches', () => {
  const pin: Shape = { type: 'Point', coordinates: [120.00005, 15.0001] };
  expect(copySpots(LOT, [lotAt(120.0001, 15), pin]).map(({ name }) => name)).toEqual([
    'south',
    'west',
  ]);
  expect(copySpots(LOT, [lotAt(120.0001, 15.0002)])).toHaveLength(4);
});

it('joins the corners of a lot that is a little off', () => {
  // Across the back of the next lot, a hair too far to the north.
  const behind = lotAt(120.0001, 14.999795);
  const copy = spotOn('east', LOT, [behind]);
  expect(copy?.shape.coordinates[0]).toContainEqual([120.0002, 14.999795]);
});

it('copies nothing but a lot with four corners', () => {
  expect(copySpots({ type: 'Point', coordinates: [120, 15] }, [])).toEqual([]);
  expect(copySpots(polygon([120, 15], [120.0001, 15], [120, 14.9999]), [])).toEqual([]);
});

const LOTS = ['Block 1, Lot 1', 'Block 1, Lot 2', 'Block 1, Lot 3', 'Block 1, Lot 5', 'Corner'].map(
  (name, index) => ({ id: index + 1, name }),
);
const without = (...names: readonly string[]) => LOTS.filter(({ name }) => !names.includes(name));

it('goes on with the next number of the block that is not on the map', () => {
  const left = without('Block 1, Lot 1', 'Block 1, Lot 2');
  expect(lotAfter('Block 1, Lot 1', 1, left, LOTS)?.name).toBe('Block 1, Lot 3');
  expect(lotAfter('Block 1, Lot 3', 2, left, LOTS)).toEqual({ id: 4, name: 'Block 1, Lot 5' });
});

it('names a lot that is not on the list yet, without an id', () => {
  expect(lotAfter('Block 1, Lot 3', 1, without(), LOTS)).toEqual({
    id: null,
    name: 'Block 1, Lot 4',
  });
});

it('follows the lot list after a name of another kind', () => {
  const list = ['A', 'B', 'C'].map((name, id) => ({ id, name }));
  expect(lotAfter('A', 1, list.slice(2), list)?.name).toBe('C');
  expect(lotAfter('C', 1, list.slice(0, 1), list)).toBeUndefined();
  expect(lotAfter(null, 1, list, list)).toBeUndefined();
});
