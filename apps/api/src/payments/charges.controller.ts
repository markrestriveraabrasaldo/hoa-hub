import { Body, Controller, Post } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import { idParamSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { ChargesService, type NewCharge } from './charges.service.js';
import { amountSchema } from './money.js';

const newChargeSchema = z.strictObject({
  lotId: idParamSchema.shape.id.nullable(),
  description: z
    .string('Enter what the charge is for.')
    .trim()
    .min(1, 'Enter what the charge is for.')
    .max(200, 'Use at most 200 characters.'),
  amount: amountSchema,
  dueOn: z.iso.date('Pick a due date.'),
});

@Allow('hoa_admin')
@Needs('dues')
@Controller('charges')
export class ChargesController {
  constructor(private readonly charges: ChargesService) {}

  @Post()
  add(
    @CurrentCaller() caller: Caller,
    @Body({ schema: newChargeSchema }) body: NewCharge,
  ): Promise<{ lots: number }> {
    return this.charges.add(caller, body);
  }
}
