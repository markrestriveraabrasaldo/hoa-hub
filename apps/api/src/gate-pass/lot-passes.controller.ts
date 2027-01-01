import { Body, Controller, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import { type IdParam, idParamSchema, type PageInput } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { MOST_PASS_LIMIT, USUAL_PASS_LIMIT } from './gate-pass.schema.js';
import { type PassLimit, PassLimitsService } from './pass-limits.service.js';
import { passListSchema } from './passes.controller.js';
import {
  type LotPassList,
  type PassForm,
  type PassGroup,
  PassesService,
} from './passes.service.js';

const LIMIT_MESSAGE = `Enter a number from ${String(USUAL_PASS_LIMIT)} to ${String(MOST_PASS_LIMIT)}.`;

const limitSchema = z.strictObject({
  activePasses: z
    .number(LIMIT_MESSAGE)
    .int(LIMIT_MESSAGE)
    .min(USUAL_PASS_LIMIT, LIMIT_MESSAGE)
    .max(MOST_PASS_LIMIT, LIMIT_MESSAGE),
});

/** The passes of any lot of the HOA, for its admins. */
@Allow('hoa_admin')
@Needs('gate_passes')
@Controller('lots/:id')
export class LotPassesController {
  constructor(
    private readonly passes: PassesService,
    private readonly limits: PassLimitsService,
  ) {}

  @Get('pass-form')
  form(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<PassForm> {
    return this.passes.form(caller, id);
  }

  @Get('passes')
  list(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: passListSchema }) { group, ...page }: PageInput & { group: PassGroup },
  ): Promise<LotPassList> {
    return this.passes.ofLot(caller, id, group, page);
  }

  @Put('pass-limit')
  @HttpCode(204)
  changeLimit(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: limitSchema }) body: PassLimit,
  ): Promise<void> {
    return this.limits.change(caller, id, body);
  }
}
