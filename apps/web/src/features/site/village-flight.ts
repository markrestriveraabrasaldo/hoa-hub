/** Where everything in the village is at one moment of the flight through it. */
export interface Moment {
  /** How far the flight is, from 0 to `FLIGHT_END`. */
  readonly time: number;
  /** Where the camera is: 0 above the village, 1 at the gate, 2 at the door. */
  readonly camera: number;
  /** How far the barrier of the gate is up, from 0 to 1. */
  readonly gate: number;
  /** How far the car is along the street, from 0 to 1. */
  readonly car: number;
  /** How much of the way from the gate to the lot is drawn, from 0 to 1. */
  readonly way: number;
}

/** What the page can ask of the village, drawn in 3D or shown as a film. */
export interface VillageView {
  show(moment: Moment): void;
  /** Turns the view a little to one side, as someone drags. */
  turn(by: number): void;
  /** Lets the view come back to the middle. */
  rest(): void;
  /** Stops drawing and frees what it holds. */
  stop(): void;
}

/** A time, and the value at that time. Between two of them the value moves evenly. */
type Stop = readonly [time: number, value: number];

const CAMERA: readonly Stop[] = [
  [1.5, 0],
  [4.1, 1],
  [5.6, 1],
  [8.4, 2],
];
const GATE: readonly Stop[] = [
  [4.1, 0],
  [4.6, 1],
  [6.2, 1],
  [6.6, 0],
];
const CAR: readonly Stop[] = [
  [1.3, 0.03],
  [4.1, 0.14],
  [4.5, 0.14],
  [5.6, 0.275],
  [8.7, 1],
];
const WAY: readonly Stop[] = [
  [0.15, 0],
  [1.45, 1],
];

/** Nothing moves before the first and after the second. */
export const FLIGHT_START = 0.15;
export const FLIGHT_END = 8.7;

function valueAt(stops: readonly Stop[], time: number): number {
  let before: Stop | null = null;
  for (const stop of stops) {
    if (time <= stop[0]) {
      return before === null
        ? stop[1]
        : before[1] + ((stop[1] - before[1]) * (time - before[0])) / (stop[0] - before[0]);
    }
    before = stop;
  }
  return before?.[1] ?? 0;
}

/** The way is drawn, the camera comes to the gate, the car goes in, and the camera follows it. */
export const momentAt = (time: number): Moment => ({
  time,
  camera: valueAt(CAMERA, time),
  gate: valueAt(GATE, time),
  car: valueAt(CAR, time),
  way: valueAt(WAY, time),
});

/** Seen from above, with the way drawn, for the page that does not move. */
export const STILL_MOMENT: Moment = { time: 1.5, camera: 0, gate: 0, car: 0.3, way: 1 };
