import { type UploadedContent, uploadOf } from '../files/file-upload.js';

/** The most a receipt can be. */
const MAX_RECEIPT_MEGABYTES = 10;

export type UploadedReceipt = UploadedContent;

/** Reads a form with one optional file, named `receipt`. */
export const ReceiptUploadInterceptor = uploadOf('receipt', MAX_RECEIPT_MEGABYTES);
