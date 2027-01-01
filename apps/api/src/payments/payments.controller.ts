import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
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
import { EXTRA_MONEY_CHOICES, PAYMENT_METHODS } from './payments.schema.js';
import type { PaymentStory } from './payment-story.js';
import {
  type PaymentInput,
  type PaymentPage,
  PaymentsService,
  type PaymentView,
} from './payments.service.js';
import { ReceiptUploadInterceptor, type UploadedReceipt } from './receipt-upload.js';

/** A reference number, or nothing when it is left empty. */
export const referenceSchema = z
  .string()
  .trim()
  .max(100, 'Use at most 100 characters.')
  .refine((typed) => typed === '' || /[^\s-]/.test(typed), 'Enter a reference number.')
  .default('')
  .transform((typed) => (typed === '' ? null : typed));

/** Every value is text, because a form with a file in it has no other kind. */
const claimSchema = z.strictObject({
  amount: amountSchema,
  paidOn: z.iso.date('Pick the date you paid.'),
  method: z.enum(PAYMENT_METHODS, 'Pick how you paid.'),
  referenceNumber: referenceSchema,
  extraMoney: z.enum(EXTRA_MONEY_CHOICES).default('credit'),
});
const submissionSchema = claimSchema.extend({ submissionKey: z.uuid() });
const editSchema = claimSchema.extend({ version: z.coerce.number().int().positive() });

/** What members send in for their own lot. Guards have no route here (design Decision 11). */
@Allow('hoa_member')
@Needs('dues')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('payment-page')
  page(@CurrentCaller() caller: Caller): Promise<PaymentPage> {
    return this.payments.page(caller);
  }

  @Allow('hoa_admin', 'hoa_member')
  @Get('lots/:id/payments')
  ofLot(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<PaymentView>> {
    return this.payments.ofLot(caller, id, page);
  }

  @Post('lots/:id/payments')
  @UseInterceptors(ReceiptUploadInterceptor)
  submit(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: submissionSchema }) body: PaymentInput & { submissionKey: string },
    @UploadedFile() receipt?: UploadedReceipt,
  ): Promise<{ id: number }> {
    return this.payments.submit(caller, id, body, receipt?.buffer);
  }

  @Get('payments/:id')
  one(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<PaymentView & PaymentStory> {
    return this.payments.one(caller, id);
  }

  @Get('payments/:id/receipt')
  receiptLink(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<{ url: string }> {
    return this.payments.receiptLink(caller, id);
  }

  @Patch('payments/:id')
  @HttpCode(204)
  @UseInterceptors(ReceiptUploadInterceptor)
  edit(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: editSchema }) body: PaymentInput & { version: number },
    @UploadedFile() receipt?: UploadedReceipt,
  ): Promise<void> {
    return this.payments.edit(caller, id, body, receipt?.buffer);
  }

  @Post('payments/:id/cancel')
  @HttpCode(204)
  cancel(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    return this.payments.cancel(caller, id);
  }
}
