import { FLIGHT_END, FLIGHT_START, type Moment, type VillageView } from './village-flight.ts';

type Shape = 'wide' | 'tall';

/** The pictures of the film, drawn from the 3D village by `e2e/record-village.mjs`. */
const FILES: Record<string, string> = import.meta.glob('./village-film/*/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

const filmOf = (shape: Shape): string[] =>
  Object.keys(FILES)
    .filter((path) => path.includes(`/${shape}/`))
    .toSorted()
    .map((path) => FILES[path] ?? '');

/** This many pictures are fetched at a time. */
const AT_ONCE = 6;
/** Every 16th picture comes first, so that the whole flight can be seen early, and then the ones between. */
const FIRST_GAP = 16;

/** This many pictures before and after the one on show are kept ready to draw. */
const READY = 6;

/** The order in which the pictures are fetched: far apart first, then closer and closer. */
export function fetchOrder(count: number): number[] {
  const order = new Set<number>([0]);
  for (let gap = FIRST_GAP; gap >= 1; gap /= 2) {
    for (let index = 0; index < count; index += gap) {
      order.add(index);
    }
  }
  return [...order];
}

/** Which of the pictures shows this moment. */
export function pictureAt(time: number, count: number): number {
  const part = (time - FLIGHT_START) / (FLIGHT_END - FLIGHT_START);
  return Math.round(Math.max(0, Math.min(1, part)) * (count - 1));
}

/** The one that has arrived and is nearest to the one that is wanted. */
export function nearest(has: (index: number) => boolean, wanted: number, count: number) {
  for (let away = 0; away < count; away += 1) {
    if (has(wanted - away)) {
      return wanted - away;
    }
    if (has(wanted + away)) {
      return wanted + away;
    }
  }
  return null;
}

/**
 * Shows the flight through the village as pictures that were drawn ahead of
 * time, for a device that is too slow to draw the village itself. Rejects when
 * the first picture does not arrive.
 */
export async function makeVillageFilm(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
): Promise<VillageView> {
  const pen = canvas.getContext('2d', { alpha: false });
  if (pen === null) {
    throw new Error('This device cannot draw.');
  }
  let shape: Shape = 'wide';
  let pictures = new Map<number, Blob>();
  let files: string[] = [];
  let time = 0;
  let drawn: number | null = null;
  let frame = 0;
  /**
   * The pictures near the one on show, unpacked. A browser unpacks a picture when it is drawn,
   * which takes a slow computer longer than a frame, and forgets it again soon after.
   */
  let ready = new Map<number, ImageBitmap | null>();

  const letGo = () => {
    for (const bitmap of ready.values()) {
      bitmap?.close();
    }
    ready = new Map();
    drawn = null;
  };

  /** Unpacks the pictures around this one, the nearest first, and lets the far ones go. */
  const prepare = async (around: number) => {
    const mine = ready;
    for (const [index, bitmap] of mine) {
      if (bitmap !== null && Math.abs(index - around) > READY) {
        bitmap.close();
        mine.delete(index);
      }
    }
    // Early on there may be none that near, and then the nearest one does.
    const closest = nearest((index) => pictures.has(index), around, files.length);
    const near = [...pictures.keys()]
      .filter((index) => Math.abs(index - around) <= READY || index === closest)
      .filter((index) => !mine.has(index))
      .toSorted((a, b) => Math.abs(a - around) - Math.abs(b - around));
    await Promise.all(
      near.map(async (index) => {
        const picture = pictures.get(index);
        if (picture === undefined) {
          return;
        }
        mine.set(index, null);
        let bitmap: ImageBitmap;
        try {
          bitmap = await createImageBitmap(picture);
        } catch {
          // A broken picture: the one beside it is shown in its place.
          return;
        }
        if (signal.aborted || ready !== mine) {
          bitmap.close();
          return;
        }
        mine.set(index, bitmap);
        drawSoon();
      }),
    );
  };

  const draw = () => {
    frame = 0;
    const count = files.length;
    const wanted = pictureAt(time, count);
    void prepare(wanted);
    const index = nearest((at) => (ready.get(at) ?? null) !== null, wanted, count);
    const picture = index === null ? null : (ready.get(index) ?? null);
    if (picture === null || index === drawn) {
      return;
    }
    drawn = index;
    if (canvas.width !== picture.width || canvas.height !== picture.height) {
      canvas.width = picture.width;
      canvas.height = picture.height;
    }
    pen.drawImage(picture, 0, 0);
  };
  const drawSoon = () => {
    if (frame === 0) {
      frame = requestAnimationFrame(draw);
    }
  };

  const fetchPicture = async (index: number, into: Map<number, Blob>) => {
    const response = await fetch(files[index] ?? '', { signal });
    if (!response.ok) {
      throw new Error('A picture of the village did not arrive.');
    }
    into.set(index, await response.blob());
    drawSoon();
  };

  /** Starts over with the pictures that fit the window, which changes when a phone is turned. */
  const begin = async () => {
    const wanted = window.innerWidth < window.innerHeight ? 'tall' : 'wide';
    if (files.length > 0 && wanted === shape) {
      return;
    }
    shape = wanted;
    files = filmOf(shape);
    const mine = new Map<number, Blob>();
    pictures = mine;
    letGo();
    const [first = 0, ...others] = fetchOrder(files.length);
    await fetchPicture(first, mine);
    const fetchOthers = async () => {
      for (let next = others.shift(); next !== undefined; next = others.shift()) {
        if (signal.aborted || pictures !== mine) {
          return;
        }
        try {
          await fetchPicture(next, mine);
        } catch {
          // The one beside it is shown in its place.
        }
      }
    };
    for (let worker = 0; worker < AT_ONCE; worker += 1) {
      void fetchOthers();
    }
  };

  await begin();
  window.addEventListener(
    'resize',
    () => {
      begin().catch(() => {
        // The last picture stays.
      });
    },
    { signal },
  );

  return {
    show(moment: Moment) {
      time = moment.time;
      drawSoon();
    },
    // A film has one point of view.
    turn() {},
    rest() {},
    stop() {
      cancelAnimationFrame(frame);
      pictures = new Map();
      letGo();
    },
  };
}
