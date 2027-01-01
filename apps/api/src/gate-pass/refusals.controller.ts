import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, CurrentSessionId, Needs } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import { MAX_REFUSAL_NOTE, REFUSAL_REASONS } from './gate-pass.schema.js';
import { type RefusalView, ScansService } from './scans.service.js';

const NOTE_MESSAGE = 'Say what the reason is.';
const common = {
  /** What was scanned or typed, again: the phone has no other way to say which pass. */
  code: z.string().trim().min(1).max(200),
  /** The same one for every try, so that it is saved once. */
  requestKey: z.uuid(),
};
const refusalSchema = z.discriminatedUnion('reason', [
  z.strictObject({ ...common, reason: z.enum(REFUSAL_REASONS).exclude(['other']) }),
  z.strictObject({
    ...common,
    reason: z.literal('other'),
    note: z
      .string(NOTE_MESSAGE)
      .trim()
      .min(1, NOTE_MESSAGE)
      .max(MAX_REFUSAL_NOTE, `Use at most ${String(MAX_REFUSAL_NOTE)} characters.`),
  }),
]);
type RefusalBody = z.infer<typeof refusalSchema>;

/** 200 also when the pass is no good any more: the answer says why, like a scan does. */
@Allow('security', 'estate_security')
@Needs('gate_passes')
@Controller('refusals')
export class RefusalsController {
  constructor(private readonly scans: ScansService) {}

  @Post()
  @HttpCode(200)
  refuse(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: refusalSchema }) { code, requestKey, ...refusal }: RefusalBody,
  ): Promise<RefusalView> {
    return this.scans.refuse(caller, sessionId, { code, requestKey, refusal });
  }
}
