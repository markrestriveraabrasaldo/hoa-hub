import { Injectable } from '@nestjs/common';
import { desc, eq, exists, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { Page } from '../auth/auth-input.js';
import { accounts, hoas, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import type { LotView } from '../auth/lots.service.js';
import { brokenConstraint } from '../database/postgres-error.js';
import { ForbiddenError, InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { type Day, dayIn } from './hoa-calendar.js';
import { type LotMoney, lockLots, moneyOf } from './ledger.js';
import { sinceTheyJoined } from '../auth/since-joined.js';
import { nameUnlessErased } from '../auth/erased.js';
import { type PaymentStory, storyOf } from './payment-story.js';
import { type Centavos, formatAmount } from './money.js';
import {
  PaymentChangedError,
  PaymentNotWaitingError,
  PaymentsNotSetUpError,
  TooManyWaitingError,
} from './payment-errors.js';
import {
  duesSettings,
  type ExtraMoneyChoice,
  type PaymentMethod,
  payments,
  type PaymentStatus,
  receipts,
  reversals,
} from './payments.schema.js';
import { type CheckedReceipt, checkReceipt, receiptProblem } from './receipt-file.js';
import {
  attachTo,
  deleteLater,
  openReceipt,
  ReceiptsService,
  type ReceiptType,
  receiptTypeOf,
} from './receipts.service.js';

/** How many payments of one lot may wait for review at once. */
const MOST_WAITING = 10;

/** What a member says they paid. */
export interface PaymentInput {
  readonly amount: Centavos;
  readonly paidOn: Day;
  readonly method: PaymentMethod;
  readonly referenceNumber: string | null;
  readonly extraMoney: ExtraMoneyChoice;
}

/** What a member needs before they pay. */
export interface PaymentPage extends LotMoney {
  readonly lot: LotView;
  readonly hoaName: string;
  readonly currency: string;
  readonly partialPaymentsAllowed: boolean;
  /** Where to send the money. Empty until an admin sets it, and then nobody can submit. */
  readonly paymentDetails: string | null;
}

export interface PaymentView {
  readonly id: number;
  readonly status: PaymentStatus;
  readonly amountClaimed: Centavos;
  /** What the admin found. Empty until it is approved. */
  readonly amountReceived: Centavos | null;
  readonly currency: string;
  readonly paidOn: Day;
  readonly method: PaymentMethod;
  readonly referenceNumber: string | null;
  readonly extraMoney: ExtraMoneyChoice;
  readonly hasReceipt: boolean;
  readonly rejectionReason: string | null;
  /** Why an approved payment was undone. Its money counts for nothing then. */
  readonly reversalReason: string | null;
  readonly submittedAt: Date;
  /** Send it back with a change, so nobody changes what they have not seen. */
  readonly version: number;
}

/** One payment of a member, with its story and what its receipt is. */
export interface OwnPayment extends PaymentView, PaymentStory {
  /** Empty when there is none that may still be opened. */
  readonly receiptType: ReceiptType | null;
}

/** What members send in for their lot (manual-payment spec). */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly scope: HoaScope,
    private readonly receiptFiles: ReceiptsService,
  ) {}

  async page(caller: Caller): Promise<PaymentPage> {
    const lotId = caller.membership?.lotId;
    if (typeof lotId !== 'number') {
      throw new ForbiddenError();
    }
    return this.scope.runFor(caller, async (data) => {
      const { id, name } = await data.get(lots, lotId);
      const [hoa] = await data.tx
        .select({ name: hoas.name })
        .from(hoas)
        .where(eq(hoas.id, data.hoaId));
      const { currency, partialPaymentsAllowed, paymentDetails } = await rulesOf(data);
      return {
        lot: { id, name },
        hoaName: hoa?.name ?? '',
        currency,
        partialPaymentsAllowed,
        paymentDetails,
        ...(await moneyOf(data, lotId)),
      };
    });
  }

  /** A lot's payments, newest first. A member sees those of their own lot since they joined. */
  async ofLot(
    caller: Caller,
    lotId: number,
    { page, pageSize }: { page: number; pageSize: number },
  ): Promise<Page<PaymentView>> {
    const isAdmin = caller.membership?.role === 'hoa_admin';
    const read = async (data: HoaData): Promise<Page<PaymentView>> => {
      if (isAdmin) {
        await data.get(lots, lotId);
      }
      const mine = isAdmin
        ? data.owns(payments, eq(payments.lotId, lotId))
        : visibleTo(data, caller, lotId);
      return {
        items: await selectPayments(data)
          .where(mine)
          .orderBy(desc(payments.id))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        total: await data.tx.$count(payments, mine),
      };
    };
    return isAdmin ? this.scope.runFor(caller, read) : this.forOwnLot(caller, lotId, read);
  }

  one(caller: Caller, paymentId: number): Promise<OwnPayment> {
    const lotId = caller.membership?.lotId ?? 0;
    return this.forOwnLot(caller, lotId, async (data) => {
      const [payment] = await selectPayments(data).where(
        visibleTo(data, caller, lotId, eq(payments.id, paymentId)),
      );
      if (payment === undefined) {
        throw new NotFoundError();
      }
      return {
        ...payment,
        receiptType: receiptTypeOf(await openReceipt(data, paymentId)),
        ...(await storyOf(data, paymentId)),
      };
    });
  }

  /** A link that downloads the receipt of a payment they may see. It works for a minute. */
  async receiptLink(caller: Caller, paymentId: number): Promise<{ url: string }> {
    const { hasReceipt: canOpen } = await this.one(caller, paymentId);
    if (!canOpen) {
      throw new NotFoundError();
    }
    return this.scope.runFor(caller, (data) => this.receiptFiles.linkTo(data, paymentId));
  }

  /**
   * Saves a payment for review and gives back its id. The same key gives back
   * the payment it already saved, for a double tap or a retry (Decision 9).
   */
  async submit(
    caller: Caller,
    lotId: number,
    input: PaymentInput & { readonly submissionKey: string },
    file: Uint8Array | undefined,
    now = new Date(),
  ): Promise<{ id: number }> {
    const { submissionKey, ...claim } = input;
    if (file === undefined && claim.referenceNumber === null) {
      throw neitherProof();
    }
    const check = async (data: HoaData): Promise<number | undefined> => {
      await lockLots(data, [lotId]);
      const [saved] = await data.tx
        .select({ id: payments.id, lotId: payments.lotId })
        .from(payments)
        .where(data.owns(payments, eq(payments.submissionKey, submissionKey)));
      if (saved !== undefined) {
        if (saved.lotId !== lotId) {
          throw new NotFoundError();
        }
        return saved.id;
      }
      const waiting = await data.tx.$count(
        payments,
        data.owns(payments, eq(payments.lotId, lotId), eq(payments.status, 'pending')),
      );
      if (waiting >= MOST_WAITING) {
        throw new TooManyWaitingError(MOST_WAITING);
      }
      await checkClaim(data, lotId, claim, now);
      return undefined;
    };

    // Before the file is touched, so nothing is stored for a payment that is refused.
    const before = await this.forOwnLot(caller, lotId, check);
    if (before !== undefined) {
      return { id: before };
    }
    const receiptId = await this.storeReceipt(caller, file, now);
    return orReferenceUsed(
      this.forOwnLot(caller, lotId, async (data) => {
        // Again: storing the file took time, and the other tap may have been faster.
        const meanwhile = await check(data);
        if (meanwhile !== undefined) {
          return { id: meanwhile };
        }
        const [payment] = await data.tx
          .insert(payments)
          .values({
            hoaId: data.hoaId,
            lotId,
            submittedByAccountId: caller.accountId,
            submissionKey,
            ...columnsOf(claim),
          })
          .returning({ id: payments.id });
        if (payment === undefined) {
          throw new Error('The database did not return the new payment.');
        }
        if (receiptId !== undefined) {
          await attachTo(data, payment.id, receiptId, now);
        }
        return payment;
      }),
    );
  }

  /** Changes a payment that still waits. Without a new file it keeps the receipt it has. */
  async edit(
    caller: Caller,
    paymentId: number,
    input: PaymentInput & { readonly version: number },
    file: Uint8Array | undefined,
    now = new Date(),
  ): Promise<void> {
    const { version, ...claim } = input;
    const lotId = caller.membership?.lotId ?? 0;
    const check = async (data: HoaData): Promise<void> => {
      await lockLots(data, [lotId]);
      const payment = await this.waiting(data, caller, lotId, paymentId);
      if (payment.version !== version) {
        throw new PaymentChangedError();
      }
      if (file === undefined && claim.referenceNumber === null && !payment.hasReceipt) {
        throw neitherProof();
      }
      await checkClaim(data, lotId, claim, now, paymentId);
    };

    await this.forOwnLot(caller, lotId, check);
    const receiptId = await this.storeReceipt(caller, file, now, paymentId);
    await orReferenceUsed(
      this.forOwnLot(caller, lotId, async (data) => {
        await check(data);
        await data.tx
          .update(payments)
          .set({ ...columnsOf(claim), version: version + 1, updatedAt: now })
          .where(data.owns(payments, eq(payments.id, paymentId)));
        if (receiptId !== undefined) {
          await attachTo(data, paymentId, receiptId, now);
        }
      }),
    );
  }

  /** Takes back a payment that still waits. Cancelling twice changes nothing. */
  async cancel(caller: Caller, paymentId: number, now = new Date()): Promise<void> {
    const lotId = caller.membership?.lotId ?? 0;
    await this.forOwnLot(caller, lotId, async (data) => {
      const payment = await this.locked(data, caller, lotId, paymentId);
      if (payment.status === 'cancelled') {
        return;
      }
      if (payment.status !== 'pending') {
        throw new PaymentNotWaitingError();
      }
      await data.tx
        .update(payments)
        .set({ status: 'cancelled', version: payment.version + 1, updatedAt: now })
        .where(data.owns(payments, eq(payments.id, paymentId)));
      await deleteLater(data, paymentId, now);
    });
  }

  /** For a member, every lot but their own does not exist (Decision 11). */
  private forOwnLot<T>(
    caller: Caller,
    lotId: number,
    work: (data: HoaData) => Promise<T>,
  ): Promise<T> {
    return caller.membership?.lotId === lotId
      ? this.scope.runFor(caller, work)
      : Promise.reject(new NotFoundError());
  }

  private async storeReceipt(
    caller: Caller,
    file: Uint8Array | undefined,
    now: Date,
    paymentId?: number,
  ): Promise<number | undefined> {
    if (file === undefined || caller.membership === undefined) {
      return undefined;
    }
    const receipt: CheckedReceipt = await checkReceipt(file);
    return this.receiptFiles.store(caller.membership.hoaId, receipt, now, paymentId);
  }

  private async waiting(data: HoaData, caller: Caller, lotId: number, paymentId: number) {
    const payment = await this.locked(data, caller, lotId, paymentId);
    if (payment.status !== 'pending') {
      throw new PaymentNotWaitingError();
    }
    return payment;
  }

  /** The payment, locked until the transaction ends, so a review and an edit cannot cross. */
  private async locked(data: HoaData, caller: Caller, lotId: number, paymentId: number) {
    const [payment] = await data.tx
      .select({
        status: payments.status,
        version: payments.version,
        hasReceipt: hasReceipt(data),
      })
      .from(payments)
      .where(visibleTo(data, caller, lotId, eq(payments.id, paymentId)))
      .for('no key update');
    if (payment === undefined) {
      throw new NotFoundError();
    }
    return payment;
  }
}

/** Members see payments made since they joined, so not those of the people before them. */
function visibleTo(data: HoaData, caller: Caller, lotId: number, also?: ReturnType<typeof eq>) {
  return data.owns(
    payments,
    eq(payments.lotId, lotId),
    also,
    sinceTheyJoined(data, caller, payments.createdAt),
  );
}

/** Whether there is a receipt that may still be opened, as `openReceipt` finds it. */
function hasReceipt(data: HoaData) {
  return exists(
    data.tx
      .select({ id: receipts.id })
      .from(receipts)
      .where(
        data.owns(
          receipts,
          eq(receipts.paymentId, payments.id),
          isNull(receipts.replacedAt),
          isNotNull(receipts.fileKey),
          ne(payments.status, 'approved'),
        ),
      ),
  ).mapWith(Boolean);
}

/** What anyone who may see a payment sees of it. Join `duesSettings` and `reversals` to it. */
export function paymentColumns(data: HoaData) {
  return {
    id: payments.id,
    status: payments.status,
    amountClaimed: payments.amountClaimed,
    amountReceived: payments.amountReceived,
    currency: sql<string>`coalesce(${duesSettings.currency}, 'PHP')`,
    paidOn: payments.paidOn,
    method: payments.method,
    referenceNumber: payments.referenceNumber,
    extraMoney: payments.extraMoney,
    hasReceipt: hasReceipt(data),
    rejectionReason: payments.rejectionReason,
    reversalReason: reversals.reason,
    submittedAt: payments.createdAt,
    version: payments.version,
  };
}

function selectPayments(data: HoaData) {
  return data.tx
    .select(paymentColumns(data))
    .from(payments)
    .leftJoin(duesSettings, eq(duesSettings.hoaId, payments.hoaId))
    .leftJoin(reversals, eq(reversals.paymentId, payments.id))
    .$dynamic();
}

function columnsOf({ amount, ...claim }: PaymentInput) {
  return { ...claim, amountClaimed: amount };
}

export async function rulesOf(data: HoaData) {
  const [settings] = await data.tx
    .select({
      currency: duesSettings.currency,
      timeZone: duesSettings.timeZone,
      partialPaymentsAllowed: duesSettings.partialPaymentsAllowed,
      paymentDetails: duesSettings.paymentDetails,
    })
    .from(duesSettings)
    .where(data.owns(duesSettings));
  return (
    settings ?? {
      currency: 'PHP',
      timeZone: 'Asia/Manila',
      partialPaymentsAllowed: true,
      paymentDetails: null,
    }
  );
}

/** What must be true of a payment when it is sent and when it is changed. */
async function checkClaim(
  data: HoaData,
  lotId: number,
  { amount, paidOn, referenceNumber }: PaymentInput,
  now: Date,
  paymentId?: number,
): Promise<void> {
  const rules = await rulesOf(data);
  if (rules.paymentDetails === null) {
    throw new PaymentsNotSetUpError();
  }
  const today = dayIn(rules.timeZone, now);
  if (paidOn > today) {
    throw fieldProblem('paidOn', 'The date paid can’t be in the future.');
  }
  if (paidOn < yearBefore(today)) {
    throw fieldProblem('paidOn', 'The date paid can’t be more than a year ago.');
  }
  if (!rules.partialPaymentsAllowed) {
    const { balance } = await moneyOf(data, lotId);
    if (amount < balance) {
      const full = formatAmount(balance, rules.currency);
      throw fieldProblem('amount', `Your HOA asks for the full ${full}.`);
    }
  }
  if (referenceNumber !== null && (await referenceIsUsed(data, referenceNumber, paymentId))) {
    throw referenceUsed();
  }
}

/** The same day last year. From February 29 it is March 1. */
function yearBefore(day: Day): Day {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() - 1);
  return date.toISOString().slice(0, 10);
}

/** The database has the last word on this (`orReferenceUsed`). This finds it before a file is stored. */
export async function referenceIsUsed(
  data: HoaData,
  typed: string,
  exceptId: number | undefined,
): Promise<boolean> {
  const key = sql`upper(regexp_replace(${typed}, '[\\s-]', '', 'g'))`;
  const used = await data.tx.$count(
    payments,
    data.owns(
      payments,
      eq(payments.referenceKey, key),
      ne(payments.referenceKey, 'CASH'),
      inArray(payments.status, ['pending', 'approved']),
      isNull(payments.replacesPaymentId),
      exceptId === undefined ? undefined : ne(payments.id, exceptId),
    ),
  );
  return used > 0;
}

/** Two payments with one number can still arrive at the same moment. The database refuses the second. */
export async function orReferenceUsed<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    throw brokenConstraint(error) === 'payments_hoa_id_reference_key_unique'
      ? referenceUsed()
      : error;
  }
}

export function referenceUsed(): InvalidInputError {
  return fieldProblem('referenceNumber', 'This reference number was already used for a payment.');
}

function neitherProof(): InvalidInputError {
  return receiptProblem('Add a receipt photo or type the reference number.');
}

export function fieldProblem(field: string, message: string): InvalidInputError {
  return new InvalidInputError([{ field, message }]);
}

/** Who sent it. Empty when the person's details were erased. Join `accounts` to it. */
export const submittedBy = nameUnlessErased(accounts, payments.hoaId, payments.createdAt);
