import { Injectable } from '@nestjs/common';
import { asc, desc, eq, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Page } from '../auth/auth-input.js';
import { accounts, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import type { LotView } from '../auth/lots.service.js';
import { NotFoundError } from '../errors/app-errors.js';
import { FileStorage } from '../files/file-storage.js';
import { billingBasics } from './dues-settings.service.js';
import type { Day } from './hoa-calendar.js';
import { applyCredit, type LotMoney, lockLots, moneyOf } from './ledger.js';
import type { Centavos } from './money.js';
import { PAYMENT_AUDIT_ACTIONS, recordPaymentEvents } from './payment-audit.js';
import { AlreadyReviewedError, PaymentChangedError } from './payment-errors.js';
import {
  duesSettings,
  payments,
  type PaymentStatus,
  receipts,
  reversals,
} from './payments.schema.js';
import {
  fieldProblem,
  orReferenceUsed,
  paymentColumns,
  type PaymentView,
  referenceIsUsed,
  referenceUsed,
} from './payments.service.js';
import { deleteLater, deleteNow } from './receipts.service.js';
import { askForCredit } from './refunds.service.js';

/** What an admin types for a payment that has no reference number, together with a note. */
const NO_REFERENCE = 'CASH';
/** How many earlier payments with the same receipt are shown. */
const MOST_REUSED = 5;

export interface WaitingPayment {
  readonly id: number;
  readonly lot: LotView;
  readonly amountClaimed: Centavos;
  readonly currency: string;
  readonly paidOn: Day;
  readonly method: PaymentView['method'];
  readonly submittedAt: Date;
}

/** An earlier payment whose receipt is the same as this one, or looks like it. */
export interface ReusedReceipt {
  readonly paymentId: number;
  readonly lot: LotView;
  readonly paidOn: Day;
  readonly status: PaymentStatus;
  /** The very same file. Otherwise it only looks alike. */
  readonly identical: boolean;
}

export interface PaymentReview extends PaymentView, LotMoney {
  readonly lot: LotView;
  /** Empty when the person's details were erased. */
  readonly submittedBy: string | null;
  readonly note: string | null;
  readonly receiptType: 'photo' | 'pdf' | null;
  readonly possiblyReused: readonly ReusedReceipt[];
}

export interface Approval {
  readonly version: number;
  /** What the admin found in the HOA's own records. */
  readonly amountReceived: Centavos;
  /** Only for a payment that has none. */
  readonly referenceNumber: string | null;
  readonly note: string | null;
}

/** An admin checks what members sent in (manual-payment spec, "Admin review"). */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly scope: HoaScope,
    private readonly files: FileStorage,
  ) {}

  /** The payments that wait, the longest waiting first. */
  waiting(
    caller: Caller,
    { page, pageSize }: { page: number; pageSize: number },
  ): Promise<Page<WaitingPayment>> {
    return this.scope.runFor(caller, async (data) => {
      const pending = data.owns(payments, eq(payments.status, 'pending'));
      const { currency } = await billingBasics(data);
      const items = await data.tx
        .select({
          id: payments.id,
          lot: { id: lots.id, name: lots.name },
          amountClaimed: payments.amountClaimed,
          paidOn: payments.paidOn,
          method: payments.method,
          submittedAt: payments.createdAt,
        })
        .from(payments)
        .innerJoin(lots, eq(lots.id, payments.lotId))
        .where(pending)
        .orderBy(asc(payments.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: items.map((item) => ({ ...item, currency })),
        total: await data.tx.$count(payments, pending),
      };
    });
  }

  one(caller: Caller, paymentId: number): Promise<PaymentReview> {
    return this.scope.runFor(caller, async (data) => {
      const [payment] = await data.tx
        .select({
          ...paymentColumns(data),
          lot: { id: lots.id, name: lots.name },
          submittedBy: sql<
            string | null
          >`CASE WHEN ${accounts.erasedAt} IS NULL THEN ${accounts.name} END`,
          note: payments.note,
        })
        .from(payments)
        .innerJoin(lots, eq(lots.id, payments.lotId))
        .innerJoin(accounts, eq(accounts.id, payments.submittedByAccountId))
        .leftJoin(duesSettings, eq(duesSettings.hoaId, payments.hoaId))
        .leftJoin(reversals, eq(reversals.paymentId, payments.id))
        .where(data.owns(payments, eq(payments.id, paymentId)));
      if (payment === undefined) {
        throw new NotFoundError();
      }
      const receipt = await openReceipt(data, paymentId);
      return {
        ...payment,
        ...(await moneyOf(data, payment.lot.id)),
        receiptType: receipt === undefined ? null : typeName(receipt.fileType),
        possiblyReused: await reusedBy(data, paymentId),
      };
    });
  }

  /** A link that downloads the receipt and works for a minute. There is none once it is approved. */
  async receiptLink(caller: Caller, paymentId: number): Promise<{ url: string }> {
    const receipt = await this.scope.runFor(caller, (data) => openReceipt(data, paymentId));
    if (receipt === undefined) {
      throw new NotFoundError();
    }
    return { url: await this.files.linkTo(receipt.fileKey) };
  }

  /** Records what was received, pays the oldest bills with it and keeps the rest as credit. */
  async approve(
    caller: Caller,
    paymentId: number,
    { version, amountReceived, referenceNumber, note }: Approval,
    now = new Date(),
  ): Promise<void> {
    await orReferenceUsed(
      this.scope.runFor(caller, async (data) => {
        const payment = await lockWaiting(data, paymentId, version);
        const reference = payment.referenceNumber ?? referenceNumber;
        if (reference === null) {
          throw fieldProblem(
            'referenceNumber',
            'Type the reference number from the receipt, or CASH with a note.',
          );
        }
        if (payment.referenceNumber === null) {
          await checkTyped(data, paymentId, reference, note);
        }
        await data.tx
          .update(payments)
          .set({
            status: 'approved',
            amountReceived,
            referenceNumber: reference,
            note,
            ...reviewedBy(caller, version, now),
          })
          .where(data.owns(payments, eq(payments.id, paymentId)));
        await applyCredit(data, [payment.lotId]);
        if (payment.extraMoney === 'refund') {
          await askForCredit(data, payment.lotId, payment.submittedByAccountId);
        }
        await deleteNow(data, paymentId, now);
        await recordPaymentEvents(data, caller, [
          {
            action: PAYMENT_AUDIT_ACTIONS.paymentApproved,
            lotId: payment.lotId,
            details: {
              paymentId,
              claimed: payment.amountClaimed,
              received: amountReceived,
              currency: (await billingBasics(data)).currency,
            },
          },
        ]);
      }),
    );
  }

  async reject(
    caller: Caller,
    paymentId: number,
    { version, reason }: { readonly version: number; readonly reason: string },
    now = new Date(),
  ): Promise<void> {
    await this.scope.runFor(caller, async (data) => {
      const payment = await lockWaiting(data, paymentId, version);
      await data.tx
        .update(payments)
        .set({
          status: 'rejected',
          rejectionReason: reason,
          ...reviewedBy(caller, version, now),
        })
        .where(data.owns(payments, eq(payments.id, paymentId)));
      await deleteLater(data, paymentId, now);
      await recordPaymentEvents(data, caller, [
        {
          action: PAYMENT_AUDIT_ACTIONS.paymentRejected,
          lotId: payment.lotId,
          details: {
            paymentId,
            claimed: payment.amountClaimed,
            currency: (await billingBasics(data)).currency,
            reason,
          },
        },
      ]);
    });
  }
}

function reviewedBy(caller: Caller, version: number, now: Date) {
  return {
    reviewedByAccountId: caller.accountId,
    reviewedAt: now,
    updatedAt: now,
    version: version + 1,
  };
}

/** The payment, locked with its lot, if it still waits and is what the admin saw (Decision 5). */
async function lockWaiting(data: HoaData, paymentId: number, version: number) {
  const thisOne = data.owns(payments, eq(payments.id, paymentId));
  const [found] = await data.tx.select({ lotId: payments.lotId }).from(payments).where(thisOne);
  if (found === undefined) {
    throw new NotFoundError();
  }
  // The lot first, as everything else that touches a lot's money does.
  await lockLots(data, [found.lotId]);
  const [payment] = await data.tx
    .select({
      lotId: payments.lotId,
      status: payments.status,
      version: payments.version,
      amountClaimed: payments.amountClaimed,
      referenceNumber: payments.referenceNumber,
      extraMoney: payments.extraMoney,
      submittedByAccountId: payments.submittedByAccountId,
    })
    .from(payments)
    .where(thisOne)
    .for('no key update');
  if (payment?.status !== 'pending') {
    throw new AlreadyReviewedError();
  }
  if (payment.version !== version) {
    throw new PaymentChangedError();
  }
  return payment;
}

/** A reference number that the admin typed, because the member gave none. */
export async function checkTyped(
  data: HoaData,
  paymentId: number | undefined,
  reference: string,
  note: string | null,
): Promise<void> {
  if (reference.replaceAll(/[\s-]/g, '').toUpperCase() === NO_REFERENCE && note === null) {
    throw fieldProblem('note', 'Add a note about the cash, such as who took it.');
  }
  if (await referenceIsUsed(data, reference, paymentId)) {
    throw referenceUsed();
  }
}

/** The receipt of a payment, while there is one that may still be opened. */
async function openReceipt(data: HoaData, paymentId: number) {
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

function typeName(fileType: string): 'photo' | 'pdf' {
  return fileType === 'application/pdf' ? 'pdf' : 'photo';
}

/** Earlier payments with the identical receipt, or with the one it looks most like. */
async function reusedBy(data: HoaData, paymentId: number): Promise<ReusedReceipt[]> {
  const earlier = alias(receipts, 'earlier');
  const identical = eq(earlier.exactFingerprint, receipts.exactFingerprint);
  const found = await data.tx
    .select({
      paymentId: payments.id,
      lot: { id: lots.id, name: lots.name },
      paidOn: payments.paidOn,
      status: payments.status,
      identical: sql<boolean>`bool_or(${identical})`,
    })
    .from(receipts)
    .innerJoin(
      earlier,
      data.owns(
        earlier,
        lt(earlier.id, receipts.id),
        isNotNull(earlier.paymentId),
        ne(earlier.paymentId, paymentId),
        or(identical, eq(earlier.id, receipts.looksLikeReceiptId)),
      ),
    )
    .innerJoin(payments, eq(payments.id, earlier.paymentId))
    .innerJoin(lots, eq(lots.id, payments.lotId))
    .where(data.owns(receipts, eq(receipts.paymentId, paymentId), isNull(receipts.replacedAt)))
    .groupBy(payments.id, lots.id)
    .orderBy(desc(payments.id))
    .limit(MOST_REUSED);
  return found;
}
