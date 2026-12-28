import sharp from 'sharp';

/** Made-up receipts, drawn with boxes only, so they look the same on every computer. */

export interface SampleReceipt {
  /** Digits and spaces. */
  readonly amount: string;
  readonly reference: string;
  readonly date: string;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly color: string;
}

const WIDTH = 1080;
const HEIGHT = 2000;
/** Which of the seven strokes of a calculator digit are on. */
const DIGITS = [
  'abcdef',
  'bc',
  'abged',
  'abgcd',
  'fgbc',
  'afgcd',
  'afgedc',
  'abc',
  'abcdefg',
  'abcfgd',
];

function digits(text: string, x: number, y: number, height: number, color = '#222222'): Box[] {
  const width = height * 0.55;
  const thick = height * 0.13;
  const half = height / 2;
  const strokes: Record<string, readonly [number, number, number, number]> = {
    a: [0, 0, width, thick],
    b: [width - thick, 0, thick, half],
    c: [width - thick, half, thick, half],
    d: [0, height - thick, width, thick],
    e: [0, half, thick, half],
    f: [0, 0, thick, half],
    g: [0, half - thick / 2, width, thick],
  };
  let left = x;
  return Array.from(text).flatMap((letter) => {
    const on = letter === ' ' ? '' : (DIGITS[Number(letter)] ?? '');
    const boxes = Array.from(on, (name): Box => {
      const [dx, dy, w, h] = strokes[name] ?? [0, 0, 0, 0];
      return { x: left + dx, y: y + dy, width: w, height: h, color };
    });
    left += letter === ' ' ? width * 0.6 : width * 1.35;
    return boxes;
  });
}

function label(y: number, width: number): Box {
  return { x: 120, y, width, height: 36, color: '#444444' };
}

function boxesOf({ amount, reference, date }: SampleReceipt): Box[] {
  return [
    { x: 0, y: 0, width: WIDTH, height: HEIGHT, color: '#1565e0' },
    ...digits('0941', 60, 30, 40, '#ffffff'),
    { x: 60, y: 260, width: 960, height: 1400, color: '#ffffff' },
    { x: 460, y: 180, width: 160, height: 160, color: '#0a3fa0' },
    { x: 370, y: 400, width: 340, height: 46, color: '#222222' },
    label(640, 200),
    ...digits(amount, 640, 640, 44),
    label(800, 380),
    ...digits(amount, 560, 780, 72),
    label(1000, 160),
    ...digits(reference, 470, 1000, 44),
    label(1120, 120),
    ...digits(date, 620, 1120, 40),
    { x: 120, y: 1300, width: 840, height: 200, color: '#dfe9fb' },
  ];
}

export function receiptPng(receipt: SampleReceipt): Promise<Buffer> {
  const drawn = boxesOf(receipt)
    .map(
      ({ x, y, width, height, color }) =>
        `<rect x="${String(x)}" y="${String(y)}" width="${String(width)}" height="${String(height)}" fill="${color}"/>`,
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(WIDTH)}" height="${String(HEIGHT)}">${drawn}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** One part of a color, from 0 to 1, as a PDF writes it. */
function part(color: string, from: number): string {
  return (Number.parseInt(color.slice(from, from + 2), 16) / 255).toFixed(3);
}

/** The same receipt as a PDF of one page. */
export function receiptPdf(receipt: SampleReceipt): Buffer {
  const page = boxesOf(receipt)
    .map(({ x, y, width, height, color }) => {
      const fill = `${part(color, 1)} ${part(color, 3)} ${part(color, 5)} rg`;
      // A PDF counts from the bottom.
      const box = [x, HEIGHT - y - height, width, height].map((side) => side.toFixed(2)).join(' ');
      return `${fill} ${box} re f`;
    })
    .join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${String(WIDTH)} ${String(HEIGHT)}] /Contents 4 0 R >>`,
    `<< /Length ${String(page.length)} >>\nstream\n${page}\nendstream`,
  ];
  let file = '%PDF-1.4\n';
  const starts = objects.map((object, index) => {
    const start = file.length;
    file += `${String(index + 1)} 0 obj\n${object}\nendobj\n`;
    return start;
  });
  const table = file.length;
  const rows = starts.map((start) => `${String(start).padStart(10, '0')} 00000 n \n`).join('');
  file += `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n${rows}`;
  file += `trailer << /Size ${String(objects.length + 1)} /Root 1 0 R >>\nstartxref\n${String(table)}\n%%EOF\n`;
  return Buffer.from(file, 'latin1');
}

/** Cuts parts of a picture off. Each part is a share of its width or height. */
export async function cropped(
  picture: Buffer,
  { top = 0, bottom = 0, sides = 0 }: { top?: number; bottom?: number; sides?: number },
): Promise<Buffer> {
  const { width, height } = await sharp(picture).metadata();
  return sharp(picture)
    .extract({
      left: Math.round(width * sides),
      top: Math.round(height * top),
      width: Math.round(width * (1 - 2 * sides)),
      height: Math.round(height * (1 - top - bottom)),
    })
    .png()
    .toBuffer();
}

/** A screenshot of the picture opened in a gallery: smaller, with a black frame, saved as a JPG. */
export async function capturedAgain(picture: Buffer): Promise<Buffer> {
  const shown = await sharp(picture)
    .resize({ width: 900, height: 1700, fit: 'inside' })
    .toBuffer({ resolveWithObject: true });
  return sharp({
    create: { width: 1080, height: 2100, channels: 3, background: '#000000' },
  })
    .composite([{ input: shown.data, left: Math.round((1080 - shown.info.width) / 2), top: 190 }])
    .jpeg({ quality: 60 })
    .toBuffer();
}
