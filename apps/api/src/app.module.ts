import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';

/** The root module. Each change in `openspec/changes/` adds one module here (API-1). */
@Module({
  imports: [ConfigModule, DatabaseModule, HealthModule],
})
export class AppModule {}
