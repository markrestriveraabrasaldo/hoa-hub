import { parentPort, workerData } from 'node:worker_threads';
import { PDFiumLibrary } from '@hyzyla/pdfium';
import { z } from 'zod';

/**
 * Draws the first page of a PDF, in a thread of its own. A PDF comes from a
 * stranger, so `render-pdf.ts` can end the thread when it takes too long.
 * Import nothing from this project here: tests run this file as it is.
 */
const { pdf, size, inColor } = z
  .object({ pdf: z.instanceof(Uint8Array), size: z.number(), inColor: z.boolean() })
  .parse(workerData);

const library = await PDFiumLibrary.init();
const document = await library.loadDocument(pdf);
const page = document.getPage(0);
const { originalWidth, originalHeight } = page.getOriginalSize();
const { data, width, height } = await page.render({
  scale: size / Math.max(originalWidth, originalHeight, 1),
  colorSpace: inColor ? 'RGBA' : 'Gray',
});
// oxlint-disable-next-line unicorn/require-post-message-target-origin -- a thread, not a window
parentPort?.postMessage({ data, width, height, channels: inColor ? 4 : 1 });
