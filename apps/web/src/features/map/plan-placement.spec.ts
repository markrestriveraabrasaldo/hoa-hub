import { MercatorCoordinate } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import type { Corners } from './draft.ts';
import type { Position } from './map-style.ts';
import {
  middleOfPlan,
  moveTo,
  placeInView,
  resizeTo,
  topOfPlan,
  turnTo,
} from './plan-placement.ts';

const VIEW = [120.73, 15.2, 120.74, 15.21] as const;
const PLAN = placeInView(VIEW, { width: 400, height: 200 });

/** The lengths of the sides as they are on the screen, in millionths of the world map. */
function sides(corners: Corners): number[] {
  const dots = corners.map((corner) => MercatorCoordinate.fromLngLat(corner));
  return dots.map((dot, index) => {
    const next = dots[(index + 1) % dots.length] ?? dot;
    return Math.hypot(next.x - dot.x, next.y - dot.y) * 1_000_000;
  });
}

function expectNear([longitude, latitude]: Position, other: Position): void {
  expect(longitude).toBeCloseTo(other[0], 6);
  expect(latitude).toBeCloseTo(other[1], 6);
}

/** Twice as wide as high, as the picture is. */
function expectSameProportions(corners: Corners): void {
  const [top = 0, right = 0, bottom = 0, left = 0] = sides(corners);
  expect(top / right).toBeCloseTo(2, 3);
  expect(bottom / left).toBeCloseTo(2, 3);
}

describe('the plan on the map', () => {
  it('starts upright in the middle of the view, all of it in sight', () => {
    expectSameProportions(PLAN);
    expectNear(middleOfPlan(PLAN), [120.735, 15.205]);
    const [topLeft, topRight, bottomRight] = PLAN;
    expect(topLeft[1]).toBe(topRight[1]);
    expect(topRight[0]).toBe(bottomRight[0]);
    expect(topLeft[0]).toBeGreaterThan(VIEW[0]);
    expect(topLeft[1]).toBeLessThan(VIEW[3]);
  });

  it('fits a tall plan in the view too', () => {
    const [topLeft, , bottomRight] = placeInView(VIEW, { width: 100, height: 900 });
    expect(topLeft[1]).toBeLessThan(VIEW[3]);
    expect(bottomRight[1]).toBeGreaterThan(VIEW[1]);
  });

  it('moves without a change of size', () => {
    const moved = moveTo(PLAN, [120.75, 15.22]);
    expectNear(middleOfPlan(moved), [120.75, 15.22]);
    expectSameProportions(moved);
    expect(sides(moved)[0]).toBeCloseTo(sides(PLAN)[0] ?? 0, 2);
  });

  it('is resized from a corner, while the corner across stays', () => {
    const [topLeft, , bottomRight] = PLAN;
    const twice: Position = [
      topLeft[0] + 2 * (bottomRight[0] - topLeft[0]),
      topLeft[1] + 2 * (bottomRight[1] - topLeft[1]),
    ];
    const resized = resizeTo(PLAN, 2, twice);
    expectNear(resized[0], topLeft);
    expectSameProportions(resized);
    expect((sides(resized)[0] ?? 0) / (sides(PLAN)[0] ?? 1)).toBeCloseTo(2, 2);
  });

  it('never flips over or disappears when a corner is pulled too far', () => {
    const [topLeft] = PLAN;
    const resized = resizeTo(PLAN, 2, [topLeft[0] - 0.01, topLeft[1] + 0.01]);
    expect(resized[2][0]).toBeGreaterThan(resized[0][0]);
    expect(resized[2][1]).toBeLessThan(resized[0][1]);
  });

  it('turns around its middle, so that its top points to the finger', () => {
    const middle = middleOfPlan(PLAN);
    const turned = turnTo(PLAN, [middle[0] + 0.01, middle[1]]);
    expectNear(middleOfPlan(turned), middle);
    expectSameProportions(turned);
    const top = topOfPlan(turned);
    expect(top[0]).toBeGreaterThan(middle[0]);
    expect(top[1]).toBeCloseTo(middle[1], 6);
  });
});
