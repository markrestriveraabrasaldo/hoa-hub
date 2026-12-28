import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from '../auth/access.js';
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
import {
  type Approval,
  type PaymentReview,
  ReviewsService,
  type WaitingPayment,
} from './reviews.service.js';

const versionSchema = z.number().int().positive();
const approvalSchema = z.strictObject({
  version: versionSchema,
  amountReceived: amountSchema,
  referenceNumber: referenceSchema,
  note: z
    .string()
    .trim()
    .max(500, 'Use at most 500 characters.')
    .default('')
    .transform((typed) => (typed === '' ? null : typed)),
});
const rejectionSchema = z.strictObject({
  version: versionSchema,
  reason: z
    .string('Say why, so the member knows what to do.')
    .trim()
    .min(1, 'Say why, so the member knows what to do.')
    .max(500, 'Use at most 500 characters.'),
});

/** Admins check what members sent in. Nobody else has a route here. */
@Allow('hoa_admin')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get('payment-reviews')
  waiting(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<WaitingPayment>> {
    return this.reviews.waiting(caller, page);
  }

  @Get('payment-reviews/:id')
  one(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<PaymentReview> {
    return this.reviews.one(caller, id);
  }

  @Get('payment-reviews/:id/receipt')
  receiptLink(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<{ url: string }> {
    return this.reviews.receiptLink(caller, id);
  }

  @Post('payments/:id/approve')
  @HttpCode(204)
  approve(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: approvalSchema }) body: Approval,
  ): Promise<void> {
    return this.reviews.approve(caller, id, body);
  }

  @Post('payments/:id/reject')
  @HttpCode(204)
  reject(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: rejectionSchema }) body: { version: number; reason: string },
  ): Promise<void> {
    return this.reviews.reject(caller, id, body);
  }
}
