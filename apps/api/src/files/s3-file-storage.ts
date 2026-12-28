import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';
import {
  FILE_LINK_SECONDS,
  FileStorage,
  FileStorageError,
  newFileKey,
  type StoredFileType,
} from './file-storage.js';

const CONNECT_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 30_000;

/** Keeps files in a private bucket at any provider that speaks the S3 standard. */
@Injectable()
export class S3FileStorage extends FileStorage implements OnApplicationShutdown {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor({ storage }: AppConfig) {
    super();
    this.bucket = storage.bucket;
    this.client = new S3Client({
      endpoint: storage.endpoint,
      region: storage.region,
      credentials: {
        accessKeyId: storage.accessKeyId,
        secretAccessKey: storage.secretAccessKey,
      },
      // The bucket goes in the path, which works at every provider.
      forcePathStyle: true,
      // The newer checksums are not understood everywhere.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      requestHandler: {
        connectionTimeout: CONNECT_TIMEOUT_MS,
        requestTimeout: REQUEST_TIMEOUT_MS,
        throwOnRequestTimeout: true,
      },
    });
  }

  override async save(content: Uint8Array, type: StoredFileType): Promise<string> {
    const key = newFileKey();
    await orStorageError(
      this.client.send(
        new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: content, ContentType: type }),
      ),
    );
    return key;
  }

  override linkTo(key: string): Promise<string> {
    return orStorageError(
      getSignedUrl(
        this.client,
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          // Downloaded, never shown as a page of its own.
          ResponseContentDisposition: 'attachment',
          ResponseCacheControl: 'private, no-store',
        }),
        { expiresIn: FILE_LINK_SECONDS },
      ),
    );
  }

  override async delete(key: string): Promise<void> {
    await orStorageError(
      this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key })),
    );
  }

  onApplicationShutdown(): void {
    this.client.destroy();
  }
}

async function orStorageError<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    throw new FileStorageError({ cause: error });
  }
}
