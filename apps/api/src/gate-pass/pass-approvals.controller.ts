import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import { type IdParam, idParamSchema, type PageInput, pageSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { PASS_TYPES } from './gate-pass.schema.js';
import { PassApprovalsService, type WaitingPasses } from './pass-approvals.service.js';
import { type PassSettings, PassSettingsService } from './pass-settings.service.js';

const REASON_MESSAGE = 'Say why, so the member understands.';
const rejectionSchema = z.strictObject({
  reason: z
    .string(REASON_MESSAGE)
    .trim()
    .min(1, REASON_MESSAGE)
    .max(500, 'Use at most 500 characters.'),
});
const settingsSchema = z.strictObject({
  needsApproval: z.array(z.enum(PASS_TYPES)).max(PASS_TYPES.length),
});

/** Admins decide about passes. Members and guards have no route here. */
@Allow('hoa_admin')
@Needs('gate_passes')
@Controller()
export class PassApprovalsController {
  constructor(
    private readonly approvals: PassApprovalsService,
    private readonly settings: PassSettingsService,
  ) {}

  @Get('pass-approvals')
  waiting(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<WaitingPasses> {
    return this.approvals.waiting(caller, page);
  }

  @Post('passes/:id/approve')
  @HttpCode(204)
  approve(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    return this.approvals.approve(caller, id);
  }

  @Post('passes/:id/reject')
  @HttpCode(204)
  reject(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: rejectionSchema }) { reason }: { reason: string },
  ): Promise<void> {
    return this.approvals.reject(caller, id, reason);
  }

  @Get('pass-settings')
  getSettings(@CurrentCaller() caller: Caller): Promise<PassSettings> {
    return this.settings.get(caller);
  }

  @Put('pass-settings')
  @HttpCode(204)
  changeSettings(
    @CurrentCaller() caller: Caller,
    @Body({ schema: settingsSchema }) body: PassSettings,
  ): Promise<void> {
    return this.settings.change(caller, body);
  }
}
