import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { GateDutyController } from './gate-duty.controller.js';
import { GateDutyService } from './gate-duty.service.js';
import { PassApprovalsController } from './pass-approvals.controller.js';
import { PassApprovalsService } from './pass-approvals.service.js';
import { PassCodes } from './pass-codes.js';
import { PassSettingsService } from './pass-settings.service.js';
import { PassesController } from './passes.controller.js';
import { PassesService } from './passes.service.js';
import { GatesController } from './gates.controller.js';
import { GatesService } from './gates.service.js';

/** The add-gate-pass module: gates, guards on duty and visitor passes. */
@Module({
  imports: [AuthModule],
  controllers: [GatesController, GateDutyController, PassesController, PassApprovalsController],
  providers: [
    GatesService,
    GateDutyService,
    PassesService,
    PassCodes,
    PassApprovalsService,
    PassSettingsService,
  ],
})
export class GatePassModule {}
