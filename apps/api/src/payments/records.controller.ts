import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import {
  type IdParam,
  idParamSchema,
  type Page,
  type PageInput,
  pageSchema,
} from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { amountSchema } from './money.js';
import { referenceSchema } from './payments.controller.js';
import { PAYMENT_METHODS } from './payments.schema.js';
import { type RecordedPayment, RecordsService } from './records.service.js';
import {
  type NewRefund,
  RefundsService,
  type RefundView,
  type WaitingRefund,
} from './refunds.service.js';
import { noteSchema, reasonSchema } from './reviews.controller.js';

const methodSchema = z.enum(PAYMENT_METHODS, 'Pick how it was paid.');
const recordSchema = z.strictObject({
  amount: amountSchema,
  paidOn: z.iso.date('Pick the date it was paid.'),
  method: methodSchema,
  referenceNumber: referenceSchema,
  note: noteSchema,
  replacesPaymentId: z.number().int().positive().optional(),
  submissionKey: z.uuid(),
});
const refundSchema = z.strictObject({
  amount: amountSchema,
  method: methodSchema,
  referenceNumber: z
    .string('Type the reference number of the refund.')
    .trim()
    .min(1, 'Type the reference number of the refund.')
    .max(100, 'Use at most 100 characters.'),
  submissionKey: z.uuid(),
});
const reversalSchema = z.strictObject({ reason: reasonSchema });

/** What admins record and undo, and what members ask back (Decisions 6 and 11). */
@Allow('hoa_admin')
@Needs('dues')
@Controller()
export class RecordsController {
  constructor(
    private readonly records: RecordsService,
    private readonly refunds: RefundsService,
  ) {}

  @Post('lots/:id/recorded-payments')
  recordPayment(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: recordSchema }) body: RecordedPayment,
  ): Promise<{ id: number }> {
    return this.records.recordPayment(caller, id, body);
  }

  @Post('payments/:id/reverse')
  @HttpCode(204)
  reversePayment(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: reversalSchema }) { reason }: { reason: string },
  ): Promise<void> {
    return this.records.reversePayment(caller, id, reason);
  }

  @Post('refunds/:id/reverse')
  @HttpCode(204)
  reverseRefund(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: reversalSchema }) { reason }: { reason: string },
  ): Promise<void> {
    return this.records.reverseRefund(caller, id, reason);
  }

  @Get('refund-requests')
  waitingRefunds(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<WaitingRefund>> {
    return this.refunds.waiting(caller, page);
  }

  @Post('lots/:id/refunds')
  recordRefund(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: refundSchema }) body: NewRefund,
  ): Promise<{ id: number }> {
    return this.refunds.record(caller, id, body);
  }

  @Allow('hoa_admin', 'hoa_member')
  @Get('lots/:id/refunds')
  refundsOfLot(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<RefundView>> {
    return this.refunds.ofLot(caller, id, page);
  }

  @Allow('hoa_member')
  @Post('lots/:id/refund-request')
  @HttpCode(204)
  askForCredit(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    return this.refunds.ask(caller, id);
  }
}
