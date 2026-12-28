import type { StoredFileType } from './file-storage.js';

/** How each kind of file begins. The name and the type a browser sends prove nothing. */
const BEGINNINGS: readonly (readonly [StoredFileType, readonly number[]])[] = [
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['application/pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]],
];

/** What an uploaded file is by what is in it. Nothing when it is no kind the app keeps. */
export function fileTypeOf(content: Uint8Array): StoredFileType | undefined {
  return BEGINNINGS.find(([, bytes]) => bytes.every((byte, at) => content[at] === byte))?.[0];
}
