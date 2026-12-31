/** What the page can ask of the 3D village. */
export interface VillageScene {
  /** Where the camera is on its way: 0 above the village, 1 at the gate, 2 at the door. */
  set(stop: number): void;
  /** How far the barrier of the gate is up, from 0 to 1. */
  gate(open: number): void;
  /** How far the car is along the street, from 0 to 1. */
  ride(along: number): void;
  /** How much of the way from the gate to the lot is drawn, from 0 to 1. */
  line(drawn: number): void;
  /** Turns the view a little to one side, as someone drags. */
  turn(by: number): void;
  /** Lets the view come back to the middle. */
  rest(): void;
  /** Stops drawing and frees what the graphics chip holds. */
  stop(): void;
}

/** Draws the village on the canvas. Throws when the device cannot draw 3D. */
export function makeVillageScene(canvas: HTMLCanvasElement): VillageScene;
