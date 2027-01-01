import { Body, Controller, Delete, Get, HttpCode, Param, Put } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import { type IdParam, idParamSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type CustomAmount, LotAmountsService } from './lot-amounts.service.js';
import { amountSchema } from './money.js';

const customAmountSchema = z.strictObject({
  monthlyAmount: amountSchema,
  /** A month, such as `2027-01`. */
  startsOn: z
    .string('Pick a month.')
    .regex(/^20\d{2}-(?:0[1-9]|1[0-2])$/, 'Pick a month.')
    .transform((month) => `${month}-01`),
});

/** What one lot pays each month, when it is not what the others pay. */
@Allow('hoa_admin')
@Needs('dues')
@Controller('lots/:id/monthly-amounts')
export class LotAmountsController {
  constructor(private readonly lotAmounts: LotAmountsService) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<CustomAmount[]> {
    return this.lotAmounts.list(caller, id);
  }

  @Put()
  @HttpCode(204)
  async set(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: customAmountSchema }) body: CustomAmount,
  ): Promise<void> {
    await this.lotAmounts.set(caller, id, body);
  }

  @Delete()
  @HttpCode(204)
  async remove(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    await this.lotAmounts.remove(caller, id);
  }
}
