import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { brokenConstraint } from '../database/postgres-error.js';
import { NotFoundError } from '../errors/app-errors.js';
import { billingBasics } from './dues-settings.service.js';
import { type Day, dayIn } from './hoa-calendar.js';
import { applyCredit, lockLots } from './ledger.js';
import type { Centavos } from './money.js';
import { PAYMENT_AUDIT_ACTIONS, recordPaymentEvents } from './payment-audit.js';
import {
  AlreadyReversedError,
  CannotReplaceError,
  PaymentNotApprovedError,
} from './payment-errors.js';
import { PaymentMailerService, type SavedEmails, saveNews } from './payment-mailer.service.js';
import { type PaymentMethod, payments, refunds, reversals } from './payments.schema.js';
import { fieldProblem, orReferenceUsed } from './payments.service.js';
import { checkTyped } from './reviews.service.js';

export interface RecordedPayment {
  readonly amount: Centavos;
  readonly paidOn: Day;
  readonly method: PaymentMethod;
  /** Left out for a payment that takes the place of another, which keeps its number. */
  readonly referenceNumber: string | null;
  readonly note: string | null;
  /** The reversed payment this one takes the place of, when it was on the wrong lot. */
  readonly replacesPaymentId?: number | undefined;
  readonly submissionKey: string;
}

/** What admins put in a lot's history themselves, and how they undo it (Decision 6). */
@Injectable()
export class RecordsService {
  constructor(
    private readonly scope: HoaScope,
    private readonly mailer: PaymentMailerService,
  ) {}

  /** Saves money the HOA already has as approved. The same key records it once. */
  async recordPayment(
    caller: Caller,
    lotId: number,
    { amount, submissionKey, replacesPaymentId, ...payment }: RecordedPayment,
    now = new Date(),
  ): Promise<{ id: number }> {
    const work = this.scope.runFor(caller, async (data) => {
      await data.get(lots, lotId);
      await lockLots(data, [lotId]);
      const [saved] = await data.tx
        .select({ id: payments.id, lotId: payments.lotId })
        .from(payments)
        .where(data.owns(payments, eq(payments.submissionKey, submissionKey)));
      if (saved !== undefined) {
        if (saved.lotId !== lotId) {
          throw new NotFoundError();
        }
        return { id: saved.id };
      }
      const { currency, timeZone } = await billingBasics(data);
      if (payment.paidOn > dayIn(timeZone, now)) {
        throw fieldProblem('paidOn', 'The date paid can’t be in the future.');
      }
      const known =
        replacesPaymentId === undefined
          ? await newReference(data, payment)
          : await referenceOfReversed(data, replacesPaymentId, { amount, note: payment.note });
      const [row] = await data.tx
        .insert(payments)
        .values({
          ...payment,
          ...known,
          hoaId: data.hoaId,
          lotId,
          submittedByAccountId: caller.accountId,
          submissionKey,
          status: 'approved',
          amountClaimed: amount,
          amountReceived: amount,
          reviewedByAccountId: caller.accountId,
          reviewedAt: now,
          replacesPaymentId,
        })
        .returning({ id: payments.id });
      if (row === undefined) {
        throw new Error('The database did not return the new payment.');
      }
      await applyCredit(data, [lotId]);
      await recordPaymentEvents(data, caller, [
        {
          action: PAYMENT_AUDIT_ACTIONS.paymentRecorded,
          lotId,
          details: { paymentId: row.id, amount, currency },
        },
      ]);
      return row;
    });
    try {
      return await orReferenceUsed(work);
    } catch (error) {
      throw brokenConstraint(error) === 'payments_replaces_payment_id_unique'
        ? new CannotReplaceError()
        : error;
    }
  }

  /** Undoes an approved payment. What it paid is owed again. */
  async reversePayment(caller: Caller, paymentId: number, reason: string): Promise<void> {
    const news = await this.scope.runFor(caller, async (data) => {
      const { lotId, status, amountReceived } = await data.get(payments, paymentId);
      if (status !== 'approved' || amountReceived === null) {
        throw new PaymentNotApprovedError();
      }
      return reverse(data, caller, { lotId, amount: amountReceived, reason, paymentId });
    });
    await this.mailer.send(news);
  }

  /** Undoes a recorded refund. Its credit comes back. */
  async reverseRefund(caller: Caller, refundId: number, reason: string): Promise<void> {
    const news = await this.scope.runFor(caller, async (data) => {
      const { lotId, amount } = await data.get(refunds, refundId);
      return reverse(data, caller, { lotId, amount, reason, refundId });
    });
    await this.mailer.send(news);
  }
}

async function reverse(
  data: HoaData,
  caller: Caller,
  {
    lotId,
    amount,
    reason,
    ...target
  }: { readonly lotId: number; readonly amount: Centavos; readonly reason: string } & (
    { readonly paymentId: number } | { readonly refundId: number }
  ),
): Promise<SavedEmails> {
  await lockLots(data, [lotId]);
  const reversed = await data.tx
    .insert(reversals)
    .values({ hoaId: data.hoaId, reason, reversedByAccountId: caller.accountId, ...target })
    .onConflictDoNothing()
    .returning({ id: reversals.id });
  if (reversed.length === 0) {
    throw new AlreadyReversedError();
  }
  await applyCredit(data, [lotId]);
  const { currency } = await billingBasics(data);
  await recordPaymentEvents(data, caller, [
    {
      action:
        'paymentId' in target
          ? PAYMENT_AUDIT_ACTIONS.paymentReversed
          : PAYMENT_AUDIT_ACTIONS.refundReversed,
      lotId,
      details: { ...target, amount, currency, reason },
    },
  ]);
  return saveNews(data, lotId, {
    ...('paymentId' in target
      ? { kind: 'payment_reversed', paymentId: target.paymentId }
      : { kind: 'refund_reversed' }),
    amount,
    currency,
    reason,
  });
}

async function newReference(
  data: HoaData,
  { referenceNumber, note }: Pick<RecordedPayment, 'referenceNumber' | 'note'>,
) {
  if (referenceNumber === null) {
    throw fieldProblem('referenceNumber', 'Type the reference number, or CASH with a note.');
  }
  await checkTyped(data, undefined, referenceNumber, note);
  return { referenceNumber };
}

/** A payment moved to the right lot keeps the number, and the note unless there is a new one. */
async function referenceOfReversed(
  data: HoaData,
  paymentId: number,
  { amount, note }: Pick<RecordedPayment, 'amount' | 'note'>,
) {
  const original = await data.get(payments, paymentId);
  const reversed = await data.tx.$count(
    reversals,
    data.owns(reversals, eq(reversals.paymentId, paymentId)),
  );
  if (reversed === 0) {
    throw new CannotReplaceError();
  }
  if (amount !== original.amountReceived) {
    // It is the same money on another lot, so it cannot become more or less.
    throw fieldProblem('amount', 'A payment that is recorded again keeps its amount.');
  }
  return { referenceNumber: original.referenceNumber, note: note ?? original.note };
}
