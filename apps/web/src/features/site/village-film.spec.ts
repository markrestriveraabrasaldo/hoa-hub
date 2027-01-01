import { describe, expect, it } from 'vitest';
import { fetchOrder, nearest, pictureAt } from './village-film.ts';
import { FLIGHT_END, FLIGHT_START, momentAt } from './village-flight.ts';

describe('the flight through the village', () => {
  it('The way is drawn, the gate opens for the car, and the camera ends at the door', () => {
    expect(momentAt(0)).toEqual({ time: 0, camera: 0, gate: 0, car: 0.03, way: 0 });
    expect(momentAt(1.5)).toMatchObject({ camera: 0, way: 1 });
    // At the gate, and the barrier is up while the car goes under it.
    expect(momentAt(5)).toMatchObject({ camera: 1, gate: 1 });
    expect(momentAt(FLIGHT_END)).toMatchObject({ camera: 2, gate: 0, car: 1, way: 1 });
  });

  it('Nothing jumps from one moment to the next', () => {
    for (let time = 0.01; time < 10; time += 0.01) {
      const [before, after] = [momentAt(time - 0.01), momentAt(time)];
      for (const what of ['camera', 'gate', 'car', 'way'] as const) {
        expect(Math.abs(after[what] - before[what])).toBeLessThan(0.03);
      }
    }
  });
});

describe('the film of the village', () => {
  it('Every picture is fetched once, and far apart ones first', () => {
    const order = fetchOrder(128);
    expect(order.slice(0, 4)).toEqual([0, 16, 32, 48]);
    expect(order.toSorted((a, b) => a - b)).toEqual(Array.from({ length: 128 }, (_, at) => at));
  });

  it('The first picture is the start of the flight and the last one its end', () => {
    expect(pictureAt(0, 128)).toBe(0);
    expect(pictureAt(FLIGHT_START, 128)).toBe(0);
    expect(pictureAt(FLIGHT_END, 128)).toBe(127);
    expect(pictureAt(11, 128)).toBe(127);
  });

  it('A picture that has not arrived: the nearest one that has is shown', () => {
    const arrived = new Set([0, 16, 32]);
    const has = (index: number) => arrived.has(index);
    expect(nearest(has, 16, 128)).toBe(16);
    expect(nearest(has, 20, 128)).toBe(16);
    expect(nearest(has, 27, 128)).toBe(32);
    expect(nearest(() => false, 5, 128)).toBeNull();
  });
});
