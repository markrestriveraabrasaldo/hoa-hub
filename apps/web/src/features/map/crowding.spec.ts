import { describe, expect, it } from 'vitest';
import { findCrowded, stepAside } from './crowding.ts';

describe('Places close together', () => {
  it('leaves the first one its icon and makes the one over it a dot', () => {
    expect(
      findCrowded([
        { x: 100, y: 100 },
        { x: 130, y: 110 },
        { x: 200, y: 100 },
      ]),
    ).toEqual([false, true, false]);
  });

  it('keeps clear of the home too, and of nothing that is a dot', () => {
    expect(
      findCrowded(
        [
          { x: 50, y: 0 },
          { x: 100, y: 0 },
        ],
        [{ x: 0, y: 0 }],
      ),
    ).toEqual([true, false]);
  });
});

describe('A place under the buttons', () => {
  const window = { edge: 300, width: 360, most: 100 };

  it('moves the map just enough to show it', () => {
    expect(stepAside([315], window)).toBe(35);
  });

  it('goes on when that brings the next one under the buttons', () => {
    expect(stepAside([310, 325], window)).toBe(45);
  });

  it('moves it out of the map when that is the shorter way', () => {
    expect(stepAside([345], window)).toBe(-35);
  });

  it('stays when nothing is there, or when it would be too far', () => {
    expect(stepAside([100, 500], window)).toBe(0);
    expect(stepAside([330], { ...window, most: 20 })).toBe(0);
  });
});
