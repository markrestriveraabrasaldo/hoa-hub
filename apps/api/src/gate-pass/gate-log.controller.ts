import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, CurrentSessionId, Needs } from '../auth/access.js';
import { type IdParam, idParamSchema, type PageInput, pageSchema } from '../auth/auth-input.js';
import type { Named } from '../auth/areas.service.js';
import type { Caller } from '../auth/caller.js';
import { type GateLog, GateLogService, type GuardLog } from './gate-log.service.js';

const daySchema = pageSchema.extend({
  /** Left out, it is today. */
  day: z.iso.date().optional(),
});
type DayQuery = z.infer<typeof daySchema>;

const logSchema = daySchema.extend({
  /** Left out, it is every gate that the caller sees. */
  gateId: idParamSchema.shape.id.optional(),
});
type LogQuery = z.infer<typeof logSchema>;

/** Who came in and out (gate-check spec, "Gate log visibility"). Each role sees its own part. */
@Needs('gate_passes')
@Controller('gate-log')
export class GateLogController {
  constructor(private readonly log: GateLogService) {}

  @Allow('hoa_admin', 'estate_admin')
  @Get()
  forAdmin(
    @CurrentCaller() caller: Caller,
    @Query({ schema: logSchema }) query: LogQuery,
  ): Promise<GateLog> {
    return this.log.forAdmin(caller, query);
  }

  /** The gates to pick from in the log. */
  @Allow('hoa_admin', 'estate_admin')
  @Get('gates')
  gates(@CurrentCaller() caller: Caller): Promise<readonly Named[]> {
    return this.log.gatesFor(caller);
  }

  /** A guard can't ask for another gate or day: there is nothing to say which. */
  @Allow('security', 'estate_security')
  @Get('today')
  forGuard(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<GuardLog> {
    return this.log.forGuard(caller, sessionId, page);
  }
}

/** The Product Owner's support view of the gate log of one HOA. */
@Allow('product_owner')
@Controller('hoas/:id/gate-log')
export class SupportGateLogController {
  constructor(private readonly log: GateLogService) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: daySchema }) query: DayQuery,
  ): Promise<GateLog> {
    return this.log.forSupport(caller, id, query);
  }
}
