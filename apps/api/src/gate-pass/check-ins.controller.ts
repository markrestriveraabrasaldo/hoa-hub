import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, CurrentSessionId, Needs } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import type { VisitorMap } from '../map/published-map.service.js';
import { ID_TYPES } from './gate-pass.schema.js';
import { LotWayService } from './lot-way.service.js';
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
const wayParamSchema = z.object({ requestKey: z.uuid() });

/** 200 also when the visitor may not come in: the answer says why, like a scan does. */
@Allow('security', 'estate_security')
@Needs('gate_passes')
@Controller('check-ins')
export class CheckInsController {
  constructor(
    private readonly scans: ScansService,
    private readonly lotWay: LotWayService,
  ) {}

  @Post()
  @HttpCode(200)
  checkIn(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: checkInSchema }) body: CheckInBody,
  ): Promise<CheckInView> {
    return this.scans.checkIn(caller, sessionId, body);
  }

  /** The way to the lot, by the key that the phone gave the check-in. */
  @Get(':requestKey/way')
  way(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Param({ schema: wayParamSchema }) { requestKey }: z.infer<typeof wayParamSchema>,
  ): Promise<{ map: VisitorMap | null }> {
    return this.lotWay.afterCheckIn(caller, sessionId, requestKey);
  }
}
