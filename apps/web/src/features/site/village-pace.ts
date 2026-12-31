/** How sharp the village is while it moves, as parts of its full sharpness. */
const SHARPNESS = [1, 0.75, 0.55] as const;
/** This many frames say how fast the device draws, after a few that the change itself slows down. */
const JUDGED = 14;
const SKIPPED = 3;
/** Slower than this between two frames is seen as stutter. */
const SLOW_MS = 24;
/** The village is sharp again after resting this long. */
const REST_MS = 350;
/** Fewer pixels must save at least this part of the time, or they are not the reason. */
const WORTH_IT = 0.85;

export interface Pace {
  /** Before each frame that is drawn, with the time of that frame. */
  moves(time: number): void;
  /** On each frame that has nothing new to draw. Says whether to draw once more, sharp. */
  rests(time: number): boolean;
}

/**
 * A device that cannot keep up draws fewer pixels while the village moves, and
 * all of them once it rests. If fewer pixels do not make it faster, something
 * else holds it back, such as a phone that saves its battery: then the village
 * stays sharp.
 */
export function keepPace(setSharpness: (part: number) => void): Pace {
  let level = 0;
  let isSettled = false;
  let atFirst = 0;
  let gaps: number[] = [];
  let last: number | null = null;
  let movedAt = 0;
  let current = 1;

  const show = (part: number) => {
    if (part !== current) {
      current = part;
      gaps = [];
      setSharpness(part);
    }
  };

  const judge = () => {
    const judged = gaps.slice(SKIPPED).toSorted((a, b) => a - b);
    const usual = judged[Math.floor(judged.length / 2)] ?? 0;
    gaps = [];
    if (level === 0) {
      atFirst = usual;
    }
    if (usual < SLOW_MS) {
      return;
    }
    if (level < SHARPNESS.length - 1) {
      level += 1;
      return;
    }
    isSettled = true;
    if (usual > atFirst * WORTH_IT) {
      level = 0;
    }
  };

  return {
    moves(time) {
      show(SHARPNESS[level] ?? 1);
      if (last !== null) {
        gaps.push(time - last);
      }
      last = time;
      movedAt = time;
      if (!isSettled && gaps.length >= JUDGED + SKIPPED) {
        judge();
      }
    },
    rests(time) {
      last = null;
      if (current === 1 || time - movedAt < REST_MS) {
        return false;
      }
      show(1);
      return true;
    },
  };
}
