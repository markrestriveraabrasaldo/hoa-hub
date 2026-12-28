import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { FakeFileStorage } from '../../test/fake-file-storage.js';
import { loadAppConfig } from '../config/app-config.js';
import { FILE_LINK_SECONDS, FileStorageError, newFileKey } from './file-storage.js';
import { S3FileStorage } from './s3-file-storage.js';

const RECEIPT = new TextEncoder().encode('A made-up receipt.');

afterEach(() => {
  vi.useRealTimers();
});

describe('S3FileStorage', () => {
  // The storage from compose.yaml, in a bucket that only tests use.
  const storage = new S3FileStorage(loadAppConfig());

  afterAll(() => {
    storage.onApplicationShutdown();
  });

  it('stores a file, gives it out through a signed link, and deletes it', async () => {
    const key = newFileKey();
    await storage.save(key, RECEIPT, 'image/png');

    const link = await storage.linkTo(key);
    const opened = await fetch(link);
    expect(opened.status).toBe(200);
    expect(new Uint8Array(await opened.arrayBuffer())).toEqual(RECEIPT);
    expect(opened.headers.get('content-type')).toBe('image/png');
    // Downloaded, never shown as a page, and never kept by a cache.
    expect(opened.headers.get('content-disposition')).toBe('attachment');
    expect(opened.headers.get('cache-control')).toBe('private, no-store');

    await storage.delete(key);
    expect((await fetch(link)).status).toBe(404);
    // A retry of the same deletion.
    await expect(storage.delete(key)).resolves.toBeUndefined();
  });

  it('opens a file only through a link that is signed, whole and recent', async () => {
    const key = newFileKey();
    await storage.save(key, RECEIPT, 'image/png');
    const other = newFileKey();
    await storage.save(other, RECEIPT, 'image/png');
    const link = await storage.linkTo(key);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() - (FILE_LINK_SECONDS + 30) * 1000 });
    const expired = await storage.linkTo(key);
    vi.useRealTimers();

    const unsigned = link.split('?')[0] ?? '';
    const forOther = link.replace(key, other);
    const longer = link.replace(
      `X-Amz-Expires=${String(FILE_LINK_SECONDS)}`,
      'X-Amz-Expires=86400',
    );
    expect(longer).not.toBe(link);
    for (const refused of [expired, unsigned, forOther, longer]) {
      expect((await fetch(refused)).status).toBe(403);
    }

    await storage.delete(key);
    await storage.delete(other);
  });

  it('names files at random', () => {
    expect(newFileKey()).toMatch(/^[\da-f-]{36}$/);
    expect(newFileKey()).not.toBe(newFileKey());
  });

  it('says so when the storage cannot be reached or refuses', async () => {
    const wrongKey = new S3FileStorage(
      loadAppConfig({ ...process.env, STORAGE_SECRET_ACCESS_KEY: 'wrong' }),
    );
    const nowhere = new S3FileStorage(
      loadAppConfig({ ...process.env, STORAGE_ENDPOINT: 'http://localhost:1' }),
    );

    await expect(wrongKey.save(newFileKey(), RECEIPT, 'image/png')).rejects.toBeInstanceOf(
      FileStorageError,
    );
    await expect(nowhere.save(newFileKey(), RECEIPT, 'image/png')).rejects.toBeInstanceOf(
      FileStorageError,
    );
    await expect(nowhere.delete('any-key')).rejects.toBeInstanceOf(FileStorageError);
    wrongKey.onApplicationShutdown();
    nowhere.onApplicationShutdown();
  });
});

describe('FakeFileStorage', () => {
  it('stores, links and deletes like the real one', async () => {
    const storage = new FakeFileStorage();
    const key = newFileKey();
    await storage.save(key, RECEIPT, 'image/png');
    const link = await storage.linkTo(key);

    expect(storage.open(link)).toEqual(RECEIPT);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + (FILE_LINK_SECONDS + 1) * 1000 });
    expect(storage.open(link)).toBeUndefined();
    vi.useRealTimers();

    await storage.delete(key);
    expect(storage.open(link)).toBeUndefined();
    await expect(storage.delete(key)).resolves.toBeUndefined();
  });

  it('fails like the real one when the storage is down, then recovers', async () => {
    const storage = new FakeFileStorage();
    storage.goDown();

    await expect(storage.save(newFileKey(), RECEIPT, 'image/png')).rejects.toBeInstanceOf(
      FileStorageError,
    );
    expect(storage.files.size).toBe(0);

    storage.comeBack();
    await storage.save(newFileKey(), RECEIPT, 'image/png');
    expect(storage.files.size).toBe(1);
  });
});
