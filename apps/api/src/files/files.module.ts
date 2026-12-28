import { Global, Module } from '@nestjs/common';
import { FileStorage } from './file-storage.js';
import { S3FileStorage } from './s3-file-storage.js';

/** Makes `FileStorage` injectable everywhere. */
@Global()
@Module({
  providers: [{ provide: FileStorage, useClass: S3FileStorage }],
  exports: [FileStorage],
})
export class FilesModule {}
