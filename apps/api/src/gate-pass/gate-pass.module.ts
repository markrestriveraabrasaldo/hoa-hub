import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MapModule } from '../map/map.module.js';
import { CheckInsController } from './check-ins.controller.js';
import { CheckOutsController } from './check-outs.controller.js';
import { ForgottenCheckOutsService } from './forgotten-check-outs.service.js';
import { GateDutyController } from './gate-duty.controller.js';
import { GateDutyService } from './gate-duty.service.js';
import { GateLogController, SupportGateLogController } from './gate-log.controller.js';
import { GateLogService } from './gate-log.service.js';
import { LateApprovalsService } from './late-approvals.service.js';
import { LogbookController } from './logbook.controller.js';
import { LogbookService } from './logbook.service.js';
import { LotWayService } from './lot-way.service.js';
import { LotPassesController } from './lot-passes.controller.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { PassApprovalsController } from './pass-approvals.controller.js';
import { PassApprovalsService } from './pass-approvals.service.js';
import { PassChangesService } from './pass-changes.service.js';
import { PassCodes } from './pass-codes.js';
import { PassLimitsService } from './pass-limits.service.js';
import { PassSettingsService } from './pass-settings.service.js';
import { PassesController } from './passes.controller.js';
import { PassesService } from './passes.service.js';
import { RefusalsController } from './refusals.controller.js';
import { RemovedMembersService } from './removed-members.service.js';
import { GatesController } from './gates.controller.js';
import { GatesService } from './gates.service.js';
import { ScansController } from './scans.controller.js';
import { ScansService } from './scans.service.js';
import { VisitorPassesController } from './visitor-passes.controller.js';
import { VisitorPassesService } from './visitor-passes.service.js';
import { VisitorPrivacyService } from './visitor-privacy.service.js';
import { WaitingCountsController } from './waiting-counts.controller.js';
import { WaitingCountsService } from './waiting-counts.service.js';

/** The add-gate-pass module: gates, guards on duty and visitor passes. */
@Module({
  imports: [AuthModule, MapModule],
  controllers: [
    GatesController,
    GateDutyController,
    PassesController,
    LotPassesController,
    PassApprovalsController,
    VisitorPassesController,
    ScansController,
    CheckInsController,
    CheckOutsController,
    RefusalsController,
    LogbookController,
    GateLogController,
    SupportGateLogController,
    NotificationsController,
    WaitingCountsController,
  ],
  providers: [
    GatesService,
    GateDutyService,
    PassesService,
    PassCodes,
    PassApprovalsService,
    PassChangesService,
    PassLimitsService,
    RemovedMembersService,
    VisitorPassesService,
    VisitorPrivacyService,
    ScansService,
    LotWayService,
    LogbookService,
    GateLogService,
    ForgottenCheckOutsService,
    LateApprovalsService,
    NotificationsService,
    PassSettingsService,
    WaitingCountsService,
  ],
})
export class GatePassModule {}
