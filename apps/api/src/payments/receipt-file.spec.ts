import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  capturedAgain,
  cropped,
  receiptPdf,
  receiptPng,
  type SampleReceipt,
} from '../../test/receipts.js';
import { InvalidInputError } from '../errors/app-errors.js';
import { checkReceipt } from './receipt-file.js';
import { firstPageOf } from '../files/render-pdf.js';
import { LOOKS_ALIKE, similarity } from './visual-fingerprint.js';

const NOVEMBER: SampleReceipt = {
  amount: '1 500 00',
  reference: '7781 2234 9056',
  date: '11 08 2026',
};
const OTHERS: readonly SampleReceipt[] = [
  // The same amount again, as people who pay every month do.
  { amount: '1 500 00', reference: '7782 9164 5530', date: '12 08 2026' },
  { amount: '1 500 00', reference: '9034 5567 1208', date: '12 09 2026' },
  { amount: '3 250 75', reference: '4410 9826 3375', date: '12 11 2026' },
  { amount: '2 000 00', reference: '6652 0193 8847', date: '10 02 2026' },
];

async function refusal(content: Uint8Array): Promise<string | undefined> {
  try {
    await checkReceipt(content);
    return undefined;
  } catch (error) {
    if (error instanceof InvalidInputError && error.fields[0]?.field === 'receipt') {
      return error.fields[0].message;
    }
    throw error;
  }
}

describe('checkReceipt', () => {
  it('knows a JPG, a PNG and a PDF by what is in them', async () => {
    const png = await receiptPng(NOVEMBER);

    expect((await checkReceipt(png)).type).toBe('image/png');
    expect((await checkReceipt(await sharp(png).jpeg().toBuffer())).type).toBe('image/jpeg');
    expect((await checkReceipt(receiptPdf(NOVEMBER))).type).toBe('application/pdf');
  });

  it('refuses anything else, whatever it is named', async () => {
    const picture = sharp(await receiptPng(NOVEMBER)).resize(200);
    const refused = [
      new TextEncoder().encode('<script>alert(1)</script>'),
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      new Uint8Array(),
      await picture.clone().webp().toBuffer(),
      await picture.clone().gif().toBuffer(),
    ];
    for (const content of refused) {
      expect(await refusal(content)).toBe('Add a JPG, a PNG or a PDF.');
    }
  });

  it('refuses a file that only begins like a picture or a PDF', async () => {
    const png = await receiptPng(NOVEMBER);

    expect(await refusal(png.subarray(0, 200))).toContain('photo can’t be opened');
    expect(await refusal(Buffer.from('%PDF-1.7 and nothing more'))).toContain(
      'PDF can’t be opened',
    );
  });

  it('gives up on a PDF that takes too long', async () => {
    expect(await firstPageOf(receiptPdf(NOVEMBER), { timeLimit: 1 })).toBeUndefined();
  });
});

describe('the fingerprints', () => {
  let original: Buffer;
  let stored: { exact: string; code: string };

  beforeAll(async () => {
    original = await receiptPng(NOVEMBER);
    const { exact, visual } = await checkReceipt(original);
    stored = { exact, code: visual.code };
  });

  const likeness = async (content: Uint8Array): Promise<number> =>
    similarity((await checkReceipt(content)).visual, stored.code);

  it('are the same for the identical file', async () => {
    const again = await checkReceipt(Buffer.from(original));

    expect(again.exact).toBe(stored.exact);
    expect(similarity(again.visual, stored.code)).toBe(1);
  });

  it.each<[string, (picture: Buffer) => Promise<Buffer>]>([
    ['made smaller', (picture) => sharp(picture).resize({ width: 540 }).png().toBuffer()],
    ['saved as a poor JPG', (picture) => sharp(picture).jpeg({ quality: 35 }).toBuffer()],
    [
      'cropped a little all around',
      (picture) => cropped(picture, { top: 0.05, bottom: 0.05, sides: 0.04 }),
    ],
    ['cut at the top and the bottom', (picture) => cropped(picture, { top: 0.1, bottom: 0.12 })],
    ['captured again', capturedAgain],
    [
      'cropped and captured again',
      async (picture) =>
        capturedAgain(await cropped(picture, { top: 0.06, bottom: 0.1, sides: 0.02 })),
    ],
  ])('recognise a receipt that was %s', async (_, change) => {
    const changed = await change(original);

    expect((await checkReceipt(changed)).exact).not.toBe(stored.exact);
    expect(await likeness(changed)).toBeGreaterThanOrEqual(LOOKS_ALIKE);
  });

  it('recognise a receipt that comes as a PDF', async () => {
    expect(await likeness(receiptPdf(NOVEMBER))).toBeGreaterThanOrEqual(LOOKS_ALIKE);
  });

  it('tell other receipts with the same layout apart', async () => {
    for (const other of OTHERS) {
      expect(await likeness(await receiptPng(other))).toBeLessThan(LOOKS_ALIKE);
    }
  });

  it('find nothing alike in a blank page', async () => {
    const blank = await sharp({
      create: { width: 600, height: 900, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer();
    const { visual } = await checkReceipt(blank);

    expect(similarity(visual, visual.code)).toBe(0);
  });
});
