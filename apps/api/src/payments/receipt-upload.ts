import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Observable } from 'rxjs';
import { MAX_RECEIPT_BYTES, receiptProblem } from './receipt-file.js';

/** What `@UploadedFile()` gives. The name and the type the sender claims are left out on purpose. */
export interface UploadedReceipt {
  readonly buffer: Uint8Array;
}

const Upload = FileInterceptor('receipt', {
  limits: { fileSize: MAX_RECEIPT_BYTES, files: 1, fields: 20, fieldSize: 10_000 },
});

/** Reads a form with one optional file, named `receipt`. It runs after the guard, so only for those allowed. */
@Injectable()
export class ReceiptUploadInterceptor implements NestInterceptor {
  private readonly upload = new Upload();

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    try {
      return await this.upload.intercept(context, next);
    } catch (error) {
      throw error instanceof PayloadTooLargeException
        ? receiptProblem('Use a file of at most 10 MB.')
        : error;
    }
  }
}
