import { Body, Controller, Get, HttpCode, Put } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, CurrentSessionId, Needs } from '../auth/access.js';
import { idSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type DutyView, GateDutyService } from './gate-duty.service.js';

const dutySchema = z.strictObject({ gateId: idSchema('Pick a gate.') });
type DutyInput = z.infer<typeof dutySchema>;

/** The gate a guard works at now. */
@Allow('security', 'estate_security')
@Needs('gate_passes')
@Controller('gate-duty')
export class GateDutyController {
  constructor(private readonly duty: GateDutyService) {}

  @Get()
  get(@CurrentCaller() caller: Caller, @CurrentSessionId() sessionId: number): Promise<DutyView> {
    return this.duty.get(caller, sessionId);
  }

  @Put()
  @HttpCode(204)
  async start(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: dutySchema }) { gateId }: DutyInput,
  ): Promise<void> {
    await this.duty.start(caller, sessionId, gateId);
  }
}
