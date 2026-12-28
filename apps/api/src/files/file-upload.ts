import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Observable } from 'rxjs';
import { InvalidInputError } from '../errors/app-errors.js';

/** What `@UploadedFile()` gives. The name and the type the sender claims are left out on purpose. */
export interface UploadedContent {
  readonly buffer: Uint8Array;
}

/**
 * An interceptor that reads a form with one optional file, in the field of
 * this name. It runs after the guard, so only for those allowed.
 */
export function uploadOf(field: string, maxMegabytes: number) {
  const Upload = FileInterceptor(field, {
    limits: { fileSize: maxMegabytes * 1024 * 1024, files: 1, fields: 20, fieldSize: 10_000 },
  });

  @Injectable()
  class UploadInterceptor implements NestInterceptor {
    private readonly upload = new Upload();

    async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
      try {
        return await this.upload.intercept(context, next);
      } catch (error) {
        throw error instanceof PayloadTooLargeException
          ? new InvalidInputError([
              { field, message: `Use a file of at most ${String(maxMegabytes)} MB.` },
            ])
          : error;
      }
    }
  }
  return UploadInterceptor;
}
