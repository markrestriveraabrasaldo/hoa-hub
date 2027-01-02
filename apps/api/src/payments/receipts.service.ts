import { Injectable } from '@nestjs/common';
import { and, asc, eq, gt, isNotNull, isNull, lte, ne } from 'drizzle-orm';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import { FileStorage, newFileKey } from '../files/file-storage.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { ReceiptNotSavedError } from './payment-errors.js';
import { payments, receipts } from './payments.schema.js';
import type { CheckedReceipt } from './receipt-file.js';
import { LOOKS_ALIKE, similarity, type VisualFingerprint } from './visual-fingerprint.js';

const HOUR_MS = 60 * 60 * 1000;
/** How long a stored file may wait for its payment to be saved. */
const UNUSED_FOR_MS = HOUR_MS;
/** How long photos of rejected and cancelled payments are kept. */
const KEPT_FOR_MS = 30 * 24 * HOUR_MS;
/** How many files or fingerprints are handled at a time. */
const BATCH = 200;

/** Keeps receipt files, and deletes them when they are no longer needed (design Decisions 7 to 9). */
@Injectable()
export class ReceiptsService {
  constructor(
    private readonly scope: HoaScope,
    private readonly files: FileStorage,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('receipt_cleanup', () => this.cleanUp(new Date()));
  }

  /**
   * Stores the file and gives back its receipt's id, for `attachTo`. Until
   * then the receipt has no payment, and the cleanup job deletes it.
   */
  async store(
    hoaId: number,
    { content, type, exact, visual }: CheckedReceipt,
    now: Date,
    /** The payment this receipt is a new one for. Its own receipts are no reuse. */
    paymentId?: number,
  ): Promise<number> {
    const fileKey = newFileKey();
    const receiptId = await this.scope.run(hoaId, async (data) => {
      const looksLikeReceiptId = await mostAlike(data, visual, paymentId);
      const [row] = await data.tx
        .insert(receipts)
        .values({
          hoaId,
          fileKey,
          fileType: type,
          exactFingerprint: exact,
          visualFingerprint: visual.code,
          looksLikeReceiptId,
          deleteAfter: new Date(now.getTime() + UNUSED_FOR_MS),
        })
        .returning({ id: receipts.id });
      if (row === undefined) {
        throw new Error('The database did not return the new receipt.');
      }
      return row.id;
    });
    try {
      await this.files.save(fileKey, content, type);
    } catch (error) {
      this.logger.error('receipt_not_saved', error, { hoaId, receiptId });
      throw new ReceiptNotSavedError();
    }
    return receiptId;
  }

  /** A link that downloads a payment's receipt and works for a minute. There is none once it is approved. */
  async linkTo(data: HoaData, paymentId: number): Promise<{ url: string }> {
    const receipt = await openReceipt(data, paymentId);
    if (receipt === undefined) {
      throw new NotFoundError();
    }
    return { url: await this.files.linkTo(receipt.fileKey) };
  }

  /** Deletes the files whose time has come. One that fails is tried again the next hour. */
  async cleanUp(now: Date): Promise<void> {
    const due = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({ id: receipts.id, hoaId: receipts.hoaId, fileKey: receipts.fileKey })
        .from(receipts)
        .where(and(isNotNull(receipts.fileKey), lte(receipts.deleteAfter, now)))
        .orderBy(asc(receipts.deleteAfter))
        .limit(BATCH),
    );
    for (const { id, hoaId, fileKey } of due) {
      try {
        if (fileKey !== null) {
          await this.files.delete(fileKey);
        }
        await this.scope.run(hoaId, async ({ tx, ...data }) => {
          const thisOne = and(eq(receipts.hoaId, data.hoaId), eq(receipts.id, id));
          // Never sent, so there is nothing to remember about it.
          await tx.delete(receipts).where(and(thisOne, isNull(receipts.paymentId)));
          await tx.update(receipts).set({ fileKey: null }).where(thisOne);
        });
      } catch (error) {
        this.logger.error('receipt_not_deleted', error, { hoaId, receiptId: id });
      }
    }
  }
}

/** The receipt of a payment, while there is one that may still be opened. */
export async function openReceipt(data: HoaData, paymentId: number) {
  const [receipt] = await data.tx
    .select({ fileKey: receipts.fileKey, fileType: receipts.fileType })
    .from(receipts)
    .innerJoin(payments, eq(payments.id, receipts.paymentId))
    .where(
      data.owns(
        receipts,
        eq(receipts.paymentId, paymentId),
        isNull(receipts.replacedAt),
        ne(payments.status, 'approved'),
      ),
    );
  return typeof receipt?.fileKey === 'string'
    ? { ...receipt, fileKey: receipt.fileKey }
    : undefined;
}

/** What the app does with it: a photo can be shown, and a PDF is a download. */
export type ReceiptType = 'photo' | 'pdf';

export function receiptTypeOf(
  receipt: { readonly fileType: string } | undefined,
): ReceiptType | null {
  if (receipt === undefined) {
    return null;
  }
  return receipt.fileType === 'application/pdf' ? 'pdf' : 'photo';
}

/** Gives a stored receipt to a payment, in place of the one it had. */
export async function attachTo(
  data: HoaData,
  paymentId: number,
  receiptId: number,
  now: Date,
): Promise<void> {
  await data.tx
    .update(receipts)
    .set({ replacedAt: now, deleteAfter: now })
    .where(data.owns(receipts, eq(receipts.paymentId, paymentId), isNull(receipts.replacedAt)));
  const attached = await data.tx
    .update(receipts)
    .set({ paymentId, deleteAfter: null })
    .where(data.owns(receipts, eq(receipts.id, receiptId), isNull(receipts.paymentId)))
    .returning({ id: receipts.id });
  if (attached.length === 0) {
    throw new Error('The stored receipt is gone.');
  }
}

/** The payment was rejected or cancelled, so its receipt goes 30 days from now. */
export async function deleteLater(data: HoaData, paymentId: number, now: Date): Promise<void> {
  await setDeleteAfter(data, paymentId, new Date(now.getTime() + KEPT_FOR_MS));
}

/** The payment was approved, so its receipt goes with the next cleanup. Nobody can open it any more. */
export async function deleteNow(data: HoaData, paymentId: number, now: Date): Promise<void> {
  await setDeleteAfter(data, paymentId, now);
}

async function setDeleteAfter(data: HoaData, paymentId: number, when: Date): Promise<void> {
  await data.tx
    .update(receipts)
    .set({ deleteAfter: when })
    .where(data.owns(receipts, eq(receipts.paymentId, paymentId), isNull(receipts.replacedAt)));
}

/** The earlier receipt of the HOA that looks most like this one, if any looks like it. */
async function mostAlike(
  data: HoaData,
  visual: VisualFingerprint,
  exceptPaymentId: number | undefined,
): Promise<number | null> {
  let best: { id: number; score: number } | undefined;
  let after = 0;
  for (;;) {
    const earlier = await data.tx
      .select({ id: receipts.id, code: receipts.visualFingerprint })
      .from(receipts)
      .where(
        data.owns(
          receipts,
          isNotNull(receipts.paymentId),
          exceptPaymentId === undefined ? undefined : ne(receipts.paymentId, exceptPaymentId),
          gt(receipts.id, after),
        ),
      )
      .orderBy(asc(receipts.id))
      .limit(BATCH);
    for (const { id, code } of earlier) {
      const score = similarity(visual, code);
      if (score >= LOOKS_ALIKE && score > (best?.score ?? 0)) {
        best = { id, score };
      }
      after = id;
    }
    if (earlier.length < BATCH) {
      return best?.id ?? null;
    }
  }
}
