import { createHash } from 'node:crypto';
import { InvalidInputError } from '../errors/app-errors.js';
import type { StoredFileType } from '../files/file-storage.js';
import { firstPageOf } from './render-pdf.js';
import { visualFingerprint, type VisualFingerprint } from './visual-fingerprint.js';

/** 10 MB, the most a receipt can be. */
export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

/** A receipt that was opened and is what it says it is. */
export interface CheckedReceipt {
  readonly content: Uint8Array;
  readonly type: StoredFileType;
  /** Only equal for the identical file. */
  readonly exact: string;
  readonly visual: VisualFingerprint;
}

/** How each kind of file begins. The name and the type a browser sends prove nothing. */
const BEGINNINGS: readonly (readonly [StoredFileType, readonly number[]])[] = [
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['application/pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]],
];

/** Opens an uploaded receipt and takes its fingerprints. Refuses anything but a JPG, a PNG or a PDF. */
export async function checkReceipt(content: Uint8Array): Promise<CheckedReceipt> {
  const type = BEGINNINGS.find(([, bytes]) => bytes.every((byte, at) => content[at] === byte))?.[0];
  if (type === undefined) {
    throw receiptProblem('Add a JPG, a PNG or a PDF.');
  }
  return {
    content,
    type,
    exact: createHash('sha256').update(content).digest('hex'),
    visual: type === 'application/pdf' ? await ofPdf(content) : await ofPicture(content),
  };
}

export function receiptProblem(message: string): InvalidInputError {
  return new InvalidInputError([{ field: 'receipt', message }]);
}

async function ofPicture(content: Uint8Array): Promise<VisualFingerprint> {
  try {
    return await visualFingerprint(content);
  } catch {
    throw receiptProblem('This photo can’t be opened. Try another one.');
  }
}

async function ofPdf(content: Uint8Array): Promise<VisualFingerprint> {
  const page = await firstPageOf(content);
  if (page === undefined) {
    throw receiptProblem(
      'This PDF can’t be opened. If it needs a password, add a photo of it instead.',
    );
  }
  return visualFingerprint(page);
}
