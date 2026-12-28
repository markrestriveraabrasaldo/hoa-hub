import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';

/** The root module. Each change in `openspec/changes/` adds one module here (API-1). */
@Module({
  imports: [HealthModule],
})
export class AppModule {}
