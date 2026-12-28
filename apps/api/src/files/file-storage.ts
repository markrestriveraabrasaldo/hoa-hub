import { randomUUID } from 'node:crypto';

/** The kinds of file the app keeps. */
export type StoredFileType = 'image/jpeg' | 'image/png' | 'application/pdf';

/** How long a link to a file works. Long enough to open it, too short to pass around. */
export const FILE_LINK_SECONDS = 60;

/** Thrown when the file storage could not do what was asked. */
export class FileStorageError extends Error {
  constructor(options?: ErrorOptions) {
    super('The file storage did not answer as expected.', options);
    this.name = 'FileStorageError';
  }
}

/**
 * Keeps private files, such as receipt photos (add-manual-payment, design
 * Decision 7). Features depend on this class, never on a provider. Nothing
 * here checks who is asking: do that before calling `linkTo`.
 */
export abstract class FileStorage {
  /**
   * Stores a file under a key from `newFileKey`. Write the key down first, so
   * a file is never kept that nobody knows about. Throws `FileStorageError`.
   */
  abstract save(key: string, content: Uint8Array, type: StoredFileType): Promise<void>;

  /**
   * A link that downloads the file, for `FILE_LINK_SECONDS`. Whoever holds it
   * can open the file until then, so never log it or email it.
   */
  abstract linkTo(key: string): Promise<string>;

  /** Deletes a file for good. A file that is already gone is not an error, so a retry is safe. */
  abstract delete(key: string): Promise<void>;
}

/** A name that says nothing about the file, the person or the HOA. */
export function newFileKey(): string {
  return randomUUID();
}
