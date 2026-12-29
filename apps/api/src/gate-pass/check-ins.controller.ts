import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, CurrentSessionId } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import { ID_TYPES } from './gate-pass.schema.js';
import { type CheckInView, ScansService } from './scans.service.js';

/** No field for the number, the name or a photo of an ID: a request with one is refused (gate-check spec, "No ID number stored"). */
const checkInSchema = z.strictObject({
  /** What was scanned or typed, again: the phone has no other way to say which pass. */
  code: z.string().trim().min(1).max(200),
  idTypes: z.array(z.enum(ID_TYPES)).min(1).max(20),
  /** The same one for every try, so that a visitor is not checked in twice. */
  requestKey: z.uuid(),
});
type CheckInBody = z.infer<typeof checkInSchema>;

/** 200 also when the visitor may not come in: the answer says why, like a scan does. */
@Allow('security', 'estate_security')
@Controller('check-ins')
export class CheckInsController {
  constructor(private readonly scans: ScansService) {}

  @Post()
  @HttpCode(200)
  checkIn(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: checkInSchema }) body: CheckInBody,
  ): Promise<CheckInView> {
    return this.scans.checkIn(caller, sessionId, body);
  }
}
