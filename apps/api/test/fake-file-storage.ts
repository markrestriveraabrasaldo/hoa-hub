import {
  FILE_LINK_SECONDS,
  FileStorage,
  FileStorageError,
  newFileKey,
  type StoredFileType,
} from '../src/files/file-storage.js';

/**
 * Stands in for the file storage in tests. It keeps files in memory, and can
 * pretend the storage is down.
 *
 * Put it in a test module with
 * `.overrideProvider(FileStorage).useValue(fakeFileStorage)`.
 */
export class FakeFileStorage extends FileStorage {
  /** The files kept right now, by key. */
  readonly files = new Map<string, { readonly content: Uint8Array; readonly type: string }>();
  private down = false;

  override save(content: Uint8Array, type: StoredFileType): Promise<string> {
    return this.answer(() => {
      const key = newFileKey();
      this.files.set(key, { content, type });
      return key;
    });
  }

  override linkTo(key: string): Promise<string> {
    return this.answer(() => {
      const expires = Date.now() + FILE_LINK_SECONDS * 1000;
      return `https://files.hoa-hub.test/${key}?expires=${String(expires)}`;
    });
  }

  override delete(key: string): Promise<void> {
    return this.answer(() => {
      this.files.delete(key);
    });
  }

  /** What someone who opens this link gets: the file, or nothing if the link expired or the file is gone. */
  open(link: string): Uint8Array | undefined {
    const { pathname, searchParams } = new URL(link);
    return Date.now() < Number(searchParams.get('expires'))
      ? this.files.get(pathname.slice(1))?.content
      : undefined;
  }

  /** From now on everything fails, as when the storage is down. */
  goDown(): void {
    this.down = true;
  }

  /** The storage works again. */
  comeBack(): void {
    this.down = false;
  }

  private answer<T>(work: () => T): Promise<T> {
    return this.down ? Promise.reject(new FileStorageError()) : Promise.resolve(work());
  }
}
