import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import type { Page, PageInput } from '../auth/auth-input.js';
import { accounts, hoas, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { HoaScope } from '../auth/hoa-scope.js';
import type { LotView } from '../auth/lots.service.js';
import { NotFoundError } from '../errors/app-errors.js';
import { PAYMENT_AUDIT_ACTIONS, recordPaymentEvents } from './payment-audit.js';
import { duesSettings, payments, reversals } from './payments.schema.js';
import { paymentColumns, type PaymentView, submittedBy } from './payments.service.js';
import { ReceiptsService } from './receipts.service.js';

export interface SupportPaymentView extends PaymentView {
  readonly lot: LotView;
  /** Empty when the person's details were erased. */
  readonly submittedBy: string | null;
}

/**
 * How a Product Owner sees the payments of an HOA. Read-only, and every look
 * is written to that HOA's audit trail in the transaction that reads, as in
 * the support view of its people.
 */
@Injectable()
export class SupportPaymentsService {
  constructor(
    private readonly scope: HoaScope,
    private readonly receiptFiles: ReceiptsService,
  ) {}

  list(
    caller: Caller,
    hoaId: number,
    { page, pageSize }: PageInput,
  ): Promise<Page<SupportPaymentView>> {
    return this.scope.run(hoaId, async (data) => {
      if ((await data.tx.$count(hoas, eq(hoas.id, hoaId))) === 0) {
        throw new NotFoundError();
      }
      await recordPaymentEvents(data, caller, [
        { action: PAYMENT_AUDIT_ACTIONS.supportPaymentsViewed, details: { page } },
      ]);
      return {
        items: await data.tx
          .select({
            ...paymentColumns(data),
            lot: { id: lots.id, name: lots.name },
            submittedBy,
          })
          .from(payments)
          .innerJoin(lots, eq(lots.id, payments.lotId))
          .innerJoin(accounts, eq(accounts.id, payments.submittedByAccountId))
          .leftJoin(duesSettings, eq(duesSettings.hoaId, payments.hoaId))
          .leftJoin(reversals, eq(reversals.paymentId, payments.id))
          .where(data.owns(payments))
          .orderBy(desc(payments.id))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        total: await data.tx.$count(payments, data.owns(payments)),
      };
    });
  }

  /** A link to one receipt that works for a minute. */
  receiptLink(caller: Caller, hoaId: number, paymentId: number): Promise<{ url: string }> {
    return this.scope.run(hoaId, async (data) => {
      const { lotId } = await data.get(payments, paymentId);
      const link = await this.receiptFiles.linkTo(data, paymentId);
      await recordPaymentEvents(data, caller, [
        { action: PAYMENT_AUDIT_ACTIONS.supportReceiptViewed, lotId, details: { paymentId } },
      ]);
      return link;
    });
  }
}
