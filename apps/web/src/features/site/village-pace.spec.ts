import { describe, expect, it } from 'vitest';
import { keepPace } from './village-pace.ts';

/** Lets the village move for a while on a device that needs `msPerFrame` at each sharpness. */
function play(msPerFrame: (sharpness: number) => number) {
  const used: number[] = [];
  let sharpness = 1;
  let time = 0;
  const pace = keepPace((part) => {
    sharpness = part;
    used.push(part);
  });
  return {
    used,
    move(frames: number) {
      for (let frame = 0; frame < frames; frame += 1) {
        time += msPerFrame(sharpness);
        pace.moves(time);
      }
    },
    rest(ms: number) {
      time += ms;
      return pace.rests(time);
    },
  };
}

describe('how sharp the village is while it moves', () => {
  it('A fast device: the village stays sharp', () => {
    const device = play(() => 16.7);
    device.move(200);
    expect(device.used).toEqual([]);
    expect(device.rest(1000)).toBe(false);
  });

  it('A slow device: fewer pixels while it moves, and all of them once it rests', () => {
    const device = play((sharpness) => 40 * sharpness ** 2);
    device.move(200);
    expect(device.used).toEqual([0.75]);
    expect(device.rest(100)).toBe(false);
    expect(device.rest(400)).toBe(true);
    expect(device.used).toEqual([0.75, 1]);
    // It is drawn sharp once, not again on each frame.
    expect(device.rest(400)).toBe(false);
    device.move(5);
    expect(device.used).toEqual([0.75, 1, 0.75]);
  });

  it('A very slow device: it goes to the fewest pixels and stays there', () => {
    const device = play((sharpness) => 200 * sharpness ** 2);
    device.move(400);
    expect(device.used).toEqual([0.75, 0.55]);
  });

  it('A phone that saves its battery: fewer pixels do not help, so the village stays sharp', () => {
    const device = play(() => 33.3);
    device.move(400);
    expect(device.used).toEqual([0.75, 0.55, 1]);
  });
});
