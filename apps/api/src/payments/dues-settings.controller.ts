import { Body, Controller, Get, Patch } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import {
  type DuesSettingsChange,
  DuesSettingsService,
  type DuesSettingsView,
} from './dues-settings.service.js';
import { amountSchema, currencySchema } from './money.js';

const changeSchema = z.strictObject({
  monthlyAmount: amountSchema.optional(),
  currency: currencySchema.optional(),
  partialPaymentsAllowed: z.boolean().optional(),
  paymentDetails: z
    .string()
    .trim()
    .max(2000, 'Use at most 2,000 characters.')
    .transform((details) => (details === '' ? null : details))
    .optional(),
});

/** The caller's own HOA's dues settings. No request can name another HOA. */
@Allow('hoa_admin')
@Needs('dues')
@Controller('dues-settings')
export class DuesSettingsController {
  constructor(private readonly settings: DuesSettingsService) {}

  @Get()
  get(@CurrentCaller() caller: Caller): Promise<DuesSettingsView> {
    return this.settings.get(caller);
  }

  @Patch()
  change(
    @CurrentCaller() caller: Caller,
    @Body({ schema: changeSchema }) body: DuesSettingsChange,
  ): Promise<DuesSettingsView> {
    return this.settings.change(caller, body);
  }
}
