import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { GateDutyController } from './gate-duty.controller.js';
import { GateDutyService } from './gate-duty.service.js';
import { GatesController } from './gates.controller.js';
import { GatesService } from './gates.service.js';

/** The add-gate-pass module: gates, guards on duty and visitor passes. */
@Module({
  imports: [AuthModule],
  controllers: [GatesController, GateDutyController],
  providers: [GatesService, GateDutyService],
})
export class GatePassModule {}
