import sharp from 'sharp';
import type { GreyPicture } from '../files/render-pdf.js';

/**
 * Tells whether two receipts look the same (add-manual-payment, design
 * Decision 8), also after one was cropped, resized or captured again.
 *
 * A fingerprint is a coarse grid over the picture. Each cell only says
 * whether it gets lighter, darker or stays the same towards the next cell.
 * That is far too little to read a name or a number from. A plain frame
 * around the picture is left out first, and two grids are slid over each
 * other to find where they fit best, so a missing top or bottom does not
 * matter.
 */

/** Cells across. A row is as high as a cell is wide. */
const COLUMNS = 48;
const HALF = COLUMNS / 2;
const MAX_ROWS = 72;
/** A smaller step in brightness, out of 255, counts as staying the same. */
const STEP = 14;
/** Two grids must share at least this much of the shorter one. */
const LEAST_OVERLAP = 0.6;
/** With fewer cells that change, there is too little to compare, as on a blank page. */
const LEAST_CELLS = 60;
/**
 * How many rows are judged together, and how many of their cells must change to
 * judge them at all. Receipts of one bank or wallet share a layout, and those of
 * one member often the amount too. Only the few rows with the date and the
 * reference number differ, so the worst rows decide, and not the whole picture.
 */
const BAND_ROWS = 2;
const LEAST_BAND_CELLS = 10;
/**
 * From this share of equal cells on, in the worst rows, two receipts look alike.
 * Tuned with made-up receipts: 55 of 56 changed copies were found, and none of
 * 56 pairs of different receipts, most of them for the same amount.
 */
export const LOOKS_ALIKE = 0.58;

const WORK_WIDTH = 800;
const WORK_HEIGHT = 1600;
const BYTES_PER_ROW = 12;

/** Which cells get lighter and which get darker, for the left and the right half of a row. */
type Row = readonly [number, number, number, number];
type Grid = readonly Row[];
const EMPTY: Row = [0, 0, 0, 0];

/** One receipt's grid, and the same grid moved and scaled a little, to line it up with others. */
export interface VisualFingerprint {
  /** To store, and to give to `similarity` later. */
  readonly code: string;
  readonly attempts: readonly Grid[];
}

/** Moves down by a part of a cell, and takes away a little of the left, the right or both. */
const DOWN = [0, 1 / 3, 2 / 3];
const ACROSS = [
  { width: 1, left: 0 },
  { width: 0.99, left: 0 },
  { width: 0.99, left: 1 },
  { width: 0.98, left: 0.5 },
  { width: 0.97, left: 0 },
  { width: 0.97, left: 1 },
];

/** From a picture file, or a picture that is already drawn. Throws when it is not a picture. */
export async function visualFingerprint(
  source: Uint8Array | GreyPicture,
): Promise<VisualFingerprint> {
  const picture = withoutFrame(await smallGrey(source));
  const attempts = await Promise.all(
    DOWN.flatMap((down) => ACROSS.map((across) => gridOf(picture, down, across))),
  );
  return { code: encode(attempts[0] ?? []), attempts };
}

/** How much a new receipt looks like a stored fingerprint, from 0 to 1. */
export function similarity(receipt: VisualFingerprint, code: string): number {
  const stored = decode(code);
  const [plain = []] = receipt.attempts;
  const place = bestPlace(plain, stored);
  // The other attempts only need a look around the place where the first one fits.
  return Math.max(
    ...receipt.attempts.flatMap((attempt) =>
      [place - 1, place, place + 1].map((offset) => compare(attempt, stored, offset).worst),
    ),
  );
}

function bestPlace(grid: Grid, stored: Grid): number {
  let best = { whole: 0, offset: 0 };
  for (let offset = -stored.length; offset < grid.length; offset += 1) {
    const { whole } = compare(grid, stored, offset);
    if (whole > best.whole) {
      best = { whole, offset };
    }
  }
  return best.offset;
}

/**
 * Of the cells that change in either grid, the share that change the same way
 * in both: over the whole picture, and in the rows where it is lowest.
 */
function compare(grid: Grid, stored: Grid, offset: number): { whole: number; worst: number } {
  const from = Math.max(0, offset);
  const to = Math.min(grid.length, stored.length + offset);
  const nothing = { whole: 0, worst: 0 };
  if (to - from < Math.min(grid.length, stored.length) * LEAST_OVERLAP) {
    return nothing;
  }
  const rows: { equal: number; either: number }[] = [];
  const all = { equal: 0, either: 0 };
  let worst = 1;
  for (let y = from; y < to; y += 1) {
    const row = compareRows(grid[y], stored[y - offset]);
    rows.push(row);
    all.equal += row.equal;
    all.either += row.either;
    const band = rows.slice(-BAND_ROWS);
    const either = band.reduce((sum, each) => sum + each.either, 0);
    if (band.length === BAND_ROWS && either >= LEAST_BAND_CELLS) {
      worst = Math.min(worst, band.reduce((sum, each) => sum + each.equal, 0) / either);
    }
  }
  return all.either < LEAST_CELLS ? nothing : { whole: all.equal / all.either, worst };
}

function compareRows(a: Row = EMPTY, b: Row = EMPTY): { equal: number; either: number } {
  return {
    equal: ones(a[0] & b[0]) + ones(a[1] & b[1]) + ones(a[2] & b[2]) + ones(a[3] & b[3]),
    either: ones(a[0] | a[2] | b[0] | b[2]) + ones(a[1] | a[3] | b[1] | b[3]),
  };
}

/** How many bits of a number are 1. */
function ones(bits: number): number {
  let left = bits - ((bits >>> 1) & 0x55_55_55_55);
  left = (left & 0x33_33_33_33) + ((left >>> 2) & 0x33_33_33_33);
  return (((left + (left >>> 4)) & 0x0f_0f_0f_0f) * 0x01_01_01_01) >>> 24;
}

async function smallGrey(source: Uint8Array | GreyPicture): Promise<GreyPicture> {
  const input =
    source instanceof Uint8Array
      ? sharp(source, { failOn: 'error' })
      : sharp(source.data, {
          raw: { width: source.width, height: source.height, channels: 1 },
        });
  const { data, info } = await input
    .timeout({ seconds: 10 })
    .rotate()
    .flatten({ background: '#fff' })
    .greyscale()
    .resize({ width: WORK_WIDTH, height: WORK_HEIGHT, fit: 'inside', withoutEnlargement: true })
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Takes away plain frames, one inside the other, such as the black around a captured screen. */
function withoutFrame(picture: GreyPicture): GreyPicture {
  const { data, width } = picture;
  const edge = Math.max(1, Math.round(width / 400));
  let [left, top, right, bottom] = [0, 0, width - 1, picture.height - 1];

  for (let frame = 0; frame < 4; frame += 1) {
    const plain = data[top * width + left] ?? 0;
    const stands = (x: number, y: number): boolean =>
      Math.abs((data[y * width + x] ?? 0) - plain) > 24;
    const rowIsPlain = (y: number): boolean => {
      let count = 0;
      for (let x = left; x <= right; x += 1) {
        count += stands(x, y) ? 1 : 0;
      }
      return count <= (right - left) / 100;
    };
    const columnIsPlain = (x: number): boolean => {
      let count = 0;
      for (let y = top; y <= bottom; y += 1) {
        count += stands(x, y) ? 1 : 0;
      }
      return count <= (bottom - top) / 100;
    };
    let [l, t, r, b] = [left, top, right, bottom];
    while (t < b && rowIsPlain(t)) {
      t += 1;
    }
    while (b > t && rowIsPlain(b)) {
      b -= 1;
    }
    while (l < r && columnIsPlain(l)) {
      l += 1;
    }
    while (r > l && columnIsPlain(r)) {
      r -= 1;
    }
    const nothingLeft = r - l < (right - left) * 0.4 || b - t < (bottom - top) * 0.2;
    if (nothingLeft || (l === left && t === top && r === right && b === bottom)) {
      break;
    }
    // The edge itself is a blend of the frame and the picture, so it goes too.
    left = l === left ? l : l + edge;
    top = t === top ? t : t + edge;
    right = r === right ? r : r - edge;
    bottom = b === bottom ? b : b - edge;
  }

  const [newWidth, newHeight] = [right - left + 1, bottom - top + 1];
  const cut = new Uint8Array(newWidth * newHeight);
  for (let y = 0; y < newHeight; y += 1) {
    const start = (top + y) * width + left;
    cut.set(data.subarray(start, start + newWidth), y * newWidth);
  }
  return { data: cut, width: newWidth, height: newHeight };
}

async function gridOf(
  { data, width, height }: GreyPicture,
  down: number,
  across: { readonly width: number; readonly left: number },
): Promise<Grid> {
  const usedWidth = Math.max(1, Math.round(width * across.width));
  const cell = usedWidth / COLUMNS;
  const top = Math.min(height - 1, Math.round(cell * down));
  const rows = Math.max(1, Math.min(MAX_ROWS, Math.floor((height - top) / cell)));
  const { data: dots } = await sharp(data, { raw: { width, height, channels: 1 } })
    .extract({
      left: Math.round((width - usedWidth) * across.left),
      top,
      width: usedWidth,
      height: Math.max(1, Math.min(height - top, Math.round(rows * cell))),
    })
    .resize({ width: COLUMNS + 1, height: rows, fit: 'fill', kernel: 'linear' })
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });

  return Array.from({ length: rows }, (_, y): Row => {
    const row: [number, number, number, number] = [0, 0, 0, 0];
    for (let x = 0; x < COLUMNS; x += 1) {
      const at = y * (COLUMNS + 1) + x;
      const step = (dots[at + 1] ?? 0) - (dots[at] ?? 0);
      const half = x < HALF ? 0 : 1;
      if (step > STEP) {
        row[half] |= 1 << (x % HALF);
      } else if (step < -STEP) {
        row[half === 0 ? 2 : 3] |= 1 << (x % HALF);
      }
    }
    return row;
  });
}

function encode(grid: Grid): string {
  const bytes = Buffer.alloc(grid.length * BYTES_PER_ROW);
  for (const [y, row] of grid.entries()) {
    for (const [index, half] of row.entries()) {
      bytes.writeUIntBE(half, y * BYTES_PER_ROW + index * 3, 3);
    }
  }
  return bytes.toString('base64');
}

function decode(code: string): Grid {
  const bytes = Buffer.from(code, 'base64');
  return Array.from({ length: Math.floor(bytes.length / BYTES_PER_ROW) }, (_, y): Row => {
    const half = (index: number): number => bytes.readUIntBE(y * BYTES_PER_ROW + index * 3, 3);
    return [half(0), half(1), half(2), half(3)];
  });
}
