import { Injectable } from '@nestjs/common';
import { asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Page } from '../auth/auth-input.js';
import { lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import type { LotView } from '../auth/lots.service.js';
import { NotFoundError } from '../errors/app-errors.js';
import { billingBasics } from './dues-settings.service.js';
import { lockLots, moneyByLot, moneyOf } from './ledger.js';
import { type Centavos, formatAmount } from './money.js';
import { PAYMENT_AUDIT_ACTIONS, recordPaymentEvents } from './payment-audit.js';
import { NoCreditError } from './payment-errors.js';
import { PaymentMailerService, saveNews } from './payment-mailer.service.js';
import { type PaymentMethod, refundRequests, refunds, reversals } from './payments.schema.js';
import { fieldProblem } from './payments.service.js';
import { sinceTheyJoined } from '../auth/since-joined.js';

export interface WaitingRefund {
  readonly id: number;
  readonly lot: LotView;
  readonly credit: Centavos;
  readonly currency: string;
  readonly requestedAt: Date;
}

export interface RefundView {
  readonly id: number;
  readonly amount: Centavos;
  readonly currency: string;
  readonly method: PaymentMethod;
  readonly referenceNumber: string;
  readonly recordedAt: Date;
  readonly reversalReason: string | null;
}

export interface NewRefund {
  readonly amount: Centavos;
  readonly method: PaymentMethod;
  readonly referenceNumber: string;
  readonly submissionKey: string;
}

/** Credit that goes back to a lot, outside the app (manual-payment spec, "Refunds"). */
@Injectable()
export class RefundsService {
  constructor(
    private readonly scope: HoaScope,
    private readonly mailer: PaymentMailerService,
  ) {}

  /** A member asks for the credit of their own lot. Asking twice changes nothing. */
  async ask(caller: Caller, lotId: number): Promise<void> {
    if (caller.membership?.lotId !== lotId) {
      throw new NotFoundError();
    }
    await this.scope.runFor(caller, async (data) => {
      await lockLots(data, [lotId]);
      if (!(await askForCredit(data, lotId, caller.accountId))) {
        throw new NoCreditError();
      }
    });
  }

  /** The lots whose members wait for their credit, the longest waiting first. */
  waiting(
    caller: Caller,
    { page, pageSize }: { page: number; pageSize: number },
  ): Promise<Page<WaitingRefund>> {
    return this.scope.runFor(caller, async (data) => {
      const { currency } = await billingBasics(data);
      const money = moneyByLot(data);
      const open = waitingRefunds(data);
      const rows = await data.tx
        .select({
          id: refundRequests.id,
          lot: { id: lots.id, name: lots.name },
          credit: money.credit,
          requestedAt: refundRequests.createdAt,
        })
        .from(refundRequests)
        .innerJoin(lots, eq(lots.id, refundRequests.lotId))
        .innerJoin(money, eq(money.lotId, refundRequests.lotId))
        .where(open)
        .orderBy(asc(refundRequests.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: rows.map((row) => ({ ...row, currency })),
        total: await data.tx.$count(refundRequests, open),
      };
    });
  }

  /** A lot's refunds, newest first. A member sees those of their own lot since they joined. */
  async ofLot(
    caller: Caller,
    lotId: number,
    { page, pageSize }: { page: number; pageSize: number },
  ): Promise<Page<RefundView>> {
    const { membership } = caller;
    const isAdmin = membership?.role === 'hoa_admin';
    if (!isAdmin && membership?.lotId !== lotId) {
      throw new NotFoundError();
    }
    return this.scope.runFor(caller, async (data) => {
      await data.get(lots, lotId);
      const { currency } = await billingBasics(data);
      const visible = data.owns(
        refunds,
        eq(refunds.lotId, lotId),
        isAdmin ? undefined : sinceTheyJoined(data, caller, refunds.createdAt),
      );
      const rows = await data.tx
        .select({
          id: refunds.id,
          amount: refunds.amount,
          method: refunds.method,
          referenceNumber: refunds.referenceNumber,
          recordedAt: refunds.createdAt,
          reversalReason: reversals.reason,
        })
        .from(refunds)
        .leftJoin(reversals, eq(reversals.refundId, refunds.id))
        .where(visible)
        .orderBy(desc(refunds.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: rows.map((row) => ({ ...row, currency })),
        total: await data.tx.$count(refunds, visible),
      };
    });
  }

  /** Records money an admin already sent back. The same key records it once. */
  async record(caller: Caller, lotId: number, refund: NewRefund): Promise<{ id: number }> {
    const { id, news } = await this.scope.runFor(caller, async (data) => {
      await data.get(lots, lotId);
      await lockLots(data, [lotId]);
      const [saved] = await data.tx
        .select({ id: refunds.id, lotId: refunds.lotId })
        .from(refunds)
        .where(data.owns(refunds, eq(refunds.submissionKey, refund.submissionKey)));
      if (saved !== undefined) {
        if (saved.lotId !== lotId) {
          throw new NotFoundError();
        }
        return { id: saved.id, news: undefined };
      }
      const { credit } = await moneyOf(data, lotId);
      const { currency } = await billingBasics(data);
      if (refund.amount > credit) {
        throw fieldProblem(
          'amount',
          `This lot has ${formatAmount(credit, currency)} credit. A refund can’t be more.`,
        );
      }
      const [row] = await data.tx
        .insert(refunds)
        .values({ hoaId: data.hoaId, lotId, recordedByAccountId: caller.accountId, ...refund })
        .returning({ id: refunds.id });
      if (row === undefined) {
        throw new Error('The database did not return the new refund.');
      }
      await data.tx
        .update(refundRequests)
        .set({ closedAt: sql`now()` })
        .where(
          data.owns(
            refundRequests,
            eq(refundRequests.lotId, lotId),
            isNull(refundRequests.closedAt),
          ),
        );
      await recordPaymentEvents(data, caller, [
        {
          action: PAYMENT_AUDIT_ACTIONS.refundRecorded,
          lotId,
          details: { refundId: row.id, amount: refund.amount, currency },
        },
      ]);
      return {
        id: row.id,
        news: await saveNews(data, lotId, {
          kind: 'refund_recorded',
          amount: refund.amount,
          currency,
        }),
      };
    });
    if (news !== undefined) {
      await this.mailer.send(news);
    }
    return { id };
  }
}

/** Whether someone waits for the credit of this lot. */
export async function isRefundRequested(data: HoaData, lotId: number): Promise<boolean> {
  const open = await data.tx.$count(
    refundRequests,
    data.owns(refundRequests, eq(refundRequests.lotId, lotId), isNull(refundRequests.closedAt)),
  );
  return open > 0;
}

/**
 * Puts a lot in the queue of refunds to send, once. Says no when it has no
 * credit. Lock the lot first.
 */
export async function askForCredit(
  data: HoaData,
  lotId: number,
  accountId: number,
): Promise<boolean> {
  const { credit } = await moneyOf(data, lotId);
  if (credit === 0) {
    return false;
  }
  await data.tx
    .insert(refundRequests)
    .values({ hoaId: data.hoaId, lotId, requestedByAccountId: accountId })
    .onConflictDoNothing();
  return true;
}

export function waitingRefunds(data: HoaData) {
  return data.owns(refundRequests, isNull(refundRequests.closedAt));
}
