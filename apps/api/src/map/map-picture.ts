import sharp, { type Sharp } from 'sharp';
import { InvalidInputError } from '../errors/app-errors.js';
import { fileTypeOf } from '../files/file-type.js';
import { firstPageOf } from '../files/render-pdf.js';
import { takeTurns } from '../files/take-turns.js';
import type { MapFileKind } from './map.schema.js';

/** A picture that was opened and drawn anew, so nothing hidden in the upload is kept. */
export interface MapPicture {
  /** Always a JPG. */
  readonly content: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/** The longest side. Many phones cannot draw a larger picture on a map. */
const PLAN_SIZE = 4096;
const PHOTO_SIZE = 1600;
/** Photos from a phone have up to 200 million dots. More than that is a trap. */
const MAX_DOTS = 220_000_000;
const TIME_LIMIT_SECONDS = 20;

/** A large picture takes much memory while it is open. */
const inTurn = takeTurns(2);

/**
 * Opens an uploaded plan or photo (design Decision 5). It is drawn anew as a
 * JPG of a size a phone can show, which also leaves out where and with what a
 * photo was taken. Of a PDF, it takes the first page.
 */
export function readPicture(kind: MapFileKind, content: Uint8Array): Promise<MapPicture> {
  return inTurn(() => (kind === 'plan' ? readPlan(content) : readPhoto(content)));
}

async function readPlan(content: Uint8Array): Promise<MapPicture> {
  const type = fileTypeOf(content);
  if (type === undefined) {
    throw problem('plan', 'Add a JPG, a PNG or a PDF.');
  }
  if (type !== 'application/pdf') {
    return draw('plan', () => open(content), PLAN_SIZE);
  }
  const page = await firstPageOf(content, { size: PLAN_SIZE, inColor: true });
  if (page === undefined) {
    throw problem(
      'plan',
      'This PDF can’t be opened. If it needs a password, add a picture of it instead.',
    );
  }
  const { data, width, height, channels } = page;
  return draw('plan', () => sharp(data, { raw: { width, height, channels } }), PLAN_SIZE);
}

function readPhoto(content: Uint8Array): Promise<MapPicture> {
  const type = fileTypeOf(content);
  if (type !== 'image/jpeg' && type !== 'image/png') {
    return Promise.reject(problem('photo', 'Add a JPG or a PNG.'));
  }
  return draw('photo', () => open(content), PHOTO_SIZE);
}

function open(content: Uint8Array): Sharp {
  return sharp(content, { failOn: 'error', limitInputPixels: MAX_DOTS });
}

async function draw(kind: MapFileKind, picture: () => Sharp, size: number): Promise<MapPicture> {
  try {
    const { data, info } = await picture()
      .timeout({ seconds: TIME_LIMIT_SECONDS })
      .rotate()
      .flatten({ background: '#fff' })
      .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      // Thin colored lines of a plan stay sharp.
      .jpeg({ quality: 85, chromaSubsampling: '4:4:4' })
      .toBuffer({ resolveWithObject: true });
    return { content: data, width: info.width, height: info.height };
  } catch {
    throw problem(kind, 'This picture can’t be opened. Try another one.');
  }
}

function problem(kind: MapFileKind, message: string): InvalidInputError {
  return new InvalidInputError([{ field: kind, message }]);
}
