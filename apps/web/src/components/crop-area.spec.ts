import { describe, expect, it } from 'vitest';
import { cropArea, partOf } from './crop-area.ts';

const PICTURE = { width: 1600, height: 1200 };
const ROOM = { width: 320, height: 400 };
const MIDDLE = { x: 0.5, y: 0.5 };

describe('what is inside the frame', () => {
  it('Whole: is all of the picture, also after a zoom in another shape', () => {
    const area = cropArea(PICTURE, ROOM, { shape: 'whole', zoom: 2, at: { x: 0.9, y: 0.1 } });
    expect(area.frame).toEqual({ width: 320, height: 240 });
    expect(partOf(PICTURE, area)).toEqual({ left: 0, top: 0, width: 1600, height: 1200 });
  });

  it('Wide: is as wide as the picture, in the shape of the notice board', () => {
    const area = cropArea(PICTURE, ROOM, { shape: 'wide', zoom: 1, at: MIDDLE });
    expect(partOf(PICTURE, area)).toEqual({ left: 0, top: 150, width: 1600, height: 900 });
  });

  it('Square: fits the lower of the two sides, and a zoom takes a smaller part', () => {
    const area = cropArea(PICTURE, ROOM, { shape: 'square', zoom: 2, at: MIDDLE });
    expect(area.frame).toEqual({ width: 320, height: 320 });
    expect(partOf(PICTURE, area)).toEqual({ left: 500, top: 300, width: 600, height: 600 });
  });

  it('never goes over an edge of the picture', () => {
    const last = cropArea(PICTURE, ROOM, { shape: 'square', zoom: 2, at: { x: 5, y: 5 } });
    expect(partOf(PICTURE, last)).toEqual({ left: 1000, top: 600, width: 600, height: 600 });
    const first = cropArea(PICTURE, ROOM, { shape: 'square', zoom: 2, at: { x: -5, y: -5 } });
    expect(partOf(PICTURE, first)).toEqual({ left: 0, top: 0, width: 600, height: 600 });
  });

  it('fits the height of a low window', () => {
    const area = cropArea(
      { width: 900, height: 1800 },
      { width: 1000, height: 300 },
      {
        shape: 'whole',
        zoom: 1,
        at: MIDDLE,
      },
    );
    expect(area.frame).toEqual({ width: 150, height: 300 });
  });
});
