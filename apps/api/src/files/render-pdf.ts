import { extname } from 'node:path';
import { Worker } from 'node:worker_threads';
import { z } from 'zod';
import { takeTurns } from './take-turns.js';

/** A picture in shades of grey, one byte for each dot. */
export interface GreyPicture {
  readonly data: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/** A page as it was drawn: one byte for each dot in grey, or four in color. */
export interface DrawnPage extends GreyPicture {
  readonly channels: 1 | 4;
}

interface DrawOptions {
  /** The longest side of the picture, in dots. */
  readonly size?: number;
  readonly inColor?: boolean;
  readonly timeLimit?: number;
}

const TIME_LIMIT_MS = 10_000;
/** Each one takes its own thread and memory, so a burst of uploads has to wait. */
const inTurn = takeTurns(2);
const DEFAULT_SIZE = 1600;
// `.ts` in tests, `.js` once built.
const WORKER = new URL(`./render-pdf.worker${extname(import.meta.url)}`, import.meta.url);

const picture = z.object({
  data: z.instanceof(Uint8Array),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  channels: z.union([z.literal(1), z.literal(4)]),
});

/** The first page of a PDF. Nothing when it cannot be opened, needs a password or takes too long. */
export function firstPageOf(
  pdf: Uint8Array,
  options: DrawOptions = {},
): Promise<DrawnPage | undefined> {
  // The time limit starts with its turn, and not while it waits.
  return inTurn(() => draw(pdf, options));
}

async function draw(
  pdf: Uint8Array,
  { size = DEFAULT_SIZE, inColor = false, timeLimit = TIME_LIMIT_MS }: DrawOptions,
): Promise<DrawnPage | undefined> {
  const worker = new Worker(WORKER, {
    workerData: { pdf, size, inColor },
    // The PDF library has nothing to say to our log.
    stdout: true,
    stderr: true,
  });
  let timer: NodeJS.Timeout | undefined;
  try {
    return await new Promise<DrawnPage | undefined>((resolve) => {
      const giveUp = (): void => {
        resolve(undefined);
      };
      timer = setTimeout(giveUp, timeLimit);
      worker.once('message', (message: unknown) => {
        resolve(picture.safeParse(message).data);
      });
      worker.once('error', giveUp);
      worker.once('exit', giveUp);
    });
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}
