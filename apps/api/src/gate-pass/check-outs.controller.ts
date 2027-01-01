import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, CurrentSessionId, Needs } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import { type CheckOutView, ScansService } from './scans.service.js';

const checkOutSchema = z.strictObject({
  /** What was scanned or typed, again: the phone has no other way to say which pass. */
  code: z.string().trim().min(1).max(200),
  /** The same one for every try, so that it is saved once. */
  requestKey: z.uuid(),
});
type CheckOutBody = z.infer<typeof checkOutSchema>;

/** 200 also when there is nobody to check out: the answer says how the pass is, like a scan does. */
@Allow('security', 'estate_security')
@Needs('gate_passes')
@Controller('check-outs')
export class CheckOutsController {
  constructor(private readonly scans: ScansService) {}

  @Post()
  @HttpCode(200)
  checkOut(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: checkOutSchema }) body: CheckOutBody,
  ): Promise<CheckOutView> {
    return this.scans.checkOut(caller, sessionId, body);
  }
}
