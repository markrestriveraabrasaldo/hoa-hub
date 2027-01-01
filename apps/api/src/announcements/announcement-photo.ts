import sharp from 'sharp';
import { InvalidInputError } from '../errors/app-errors.js';
import { fileTypeOf } from '../files/file-type.js';
import { takeTurns } from '../files/take-turns.js';

/** The most a photo of a post can be, as for a receipt photo. */
export const MAX_PHOTO_MEGABYTES = 10;
const MAX_WIDTH = 1600;
/** Photos from a phone have up to 200 million dots. More than that is a trap. */
const MAX_DOTS = 220_000_000;
const TIME_LIMIT_SECONDS = 20;

/** A large picture takes much memory while it is open. */
const inTurn = takeTurns(2);

/**
 * Opens the photo of a post and draws it anew as a JPEG of at most 1600 pixels
 * wide (design Decision 5). What it is comes from its first bytes, never from
 * its name. Drawing it anew leaves out where and when it was taken.
 */
export function readPhoto(content: Uint8Array): Promise<Uint8Array> {
  const type = fileTypeOf(content);
  if (type !== 'image/jpeg' && type !== 'image/png') {
    return Promise.reject(problem('Use a JPEG or PNG.'));
  }
  return inTurn(async () => {
    try {
      return await sharp(content, { failOn: 'error', limitInputPixels: MAX_DOTS })
        .timeout({ seconds: TIME_LIMIT_SECONDS })
        .rotate()
        .flatten({ background: '#fff' })
        .resize({ width: MAX_WIDTH, withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
    } catch {
      throw problem('This picture can’t be opened. Use another JPEG or PNG.');
    }
  });
}

function problem(message: string): InvalidInputError {
  return new InvalidInputError([{ field: 'photo', message }]);
}
