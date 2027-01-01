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
  let pictures = new Map<number, HTMLImageElement>();
  let files: string[] = [];
  let time = 0;
  let drawn: HTMLImageElement | null = null;
  let frame = 0;

  const draw = () => {
    frame = 0;
    const index = nearest((at) => pictures.has(at), pictureAt(time, files.length), files.length);
    const picture = index === null ? undefined : pictures.get(index);
    if (picture === undefined || picture === drawn) {
      return;
    }
    drawn = picture;
    if (canvas.width !== picture.naturalWidth || canvas.height !== picture.naturalHeight) {
      canvas.width = picture.naturalWidth;
      canvas.height = picture.naturalHeight;
    }
    pen.drawImage(picture, 0, 0);
  };
  const drawSoon = () => {
    if (frame === 0) {
      frame = requestAnimationFrame(draw);
    }
  };

  const fetchPicture = async (index: number, into: Map<number, HTMLImageElement>) => {
    const picture = new Image();
    picture.src = files[index] ?? '';
    await picture.decode();
    into.set(index, picture);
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
    const mine = new Map<number, HTMLImageElement>();
    pictures = mine;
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
    },
  };
}
