import { Controller, Get, Param, Query } from '@nestjs/common';
import type { z } from 'zod';
import { Allow, CurrentCaller } from '../auth/access.js';
import {
  type IdParam,
  idParamSchema,
  type Page,
  type PageInput,
  pageSchema,
} from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type SupportPaymentView, SupportPaymentsService } from './support-payments.service.js';

/** A payment of an HOA, where the HOA is in the address too. */
const hoaPaymentParamSchema = idParamSchema.extend({ paymentId: idParamSchema.shape.id });
type HoaPaymentParam = z.infer<typeof hoaPaymentParamSchema>;

/** The Product Owner's support view of the payments of one HOA. There is nothing to change here. */
@Allow('product_owner')
@Controller('hoas/:id/payments')
export class SupportPaymentsController {
  constructor(private readonly support: SupportPaymentsService) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<SupportPaymentView>> {
    return this.support.list(caller, id, page);
  }

  @Get(':paymentId/receipt')
  receiptLink(
    @CurrentCaller() caller: Caller,
    @Param({ schema: hoaPaymentParamSchema }) { id, paymentId }: HoaPaymentParam,
  ): Promise<{ url: string }> {
    return this.support.receiptLink(caller, id, paymentId);
  }
}
