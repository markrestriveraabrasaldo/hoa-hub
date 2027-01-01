import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FeaturesController } from './features.controller.js';
import { FeaturesService } from './features.service.js';

/** The add-hoa-features module: the switches of each HOA. It is apart because it counts in every other module. */
@Module({
  imports: [AuthModule],
  controllers: [FeaturesController],
  providers: [FeaturesService],
})
export class FeaturesModule {}
