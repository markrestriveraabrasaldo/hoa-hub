import { extname } from 'node:path';
import { Worker } from 'node:worker_threads';
import { z } from 'zod';

/** A picture in shades of grey, one byte for each dot. */
export interface GreyPicture {
  readonly data: Uint8Array;
  readonly width: number;
  readonly height: number;
}

const TIME_LIMIT_MS = 10_000;
const LONGEST_SIDE = 1600;
// `.ts` in tests, `.js` once built.
const WORKER = new URL(`./render-pdf.worker${extname(import.meta.url)}`, import.meta.url);

const picture = z.object({
  data: z.instanceof(Uint8Array),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

/** The first page of a PDF. Nothing when it cannot be opened, needs a password or takes too long. */
export async function firstPageOf(
  pdf: Uint8Array,
  timeLimit = TIME_LIMIT_MS,
): Promise<GreyPicture | undefined> {
  const worker = new Worker(WORKER, {
    workerData: { pdf, size: LONGEST_SIDE },
    // The PDF library has nothing to say to our log.
    stdout: true,
    stderr: true,
  });
  let timer: NodeJS.Timeout | undefined;
  try {
    return await new Promise<GreyPicture | undefined>((resolve) => {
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
