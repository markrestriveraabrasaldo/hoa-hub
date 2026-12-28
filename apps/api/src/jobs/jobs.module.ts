import { Global, Module } from '@nestjs/common';
import { PgBossScheduledJobs } from './pg-boss-scheduled-jobs.js';
import { ScheduledJobs } from './scheduled-jobs.js';

/** Scheduled work for every feature module. */
@Global()
@Module({
  providers: [{ provide: ScheduledJobs, useClass: PgBossScheduledJobs }],
  exports: [ScheduledJobs],
})
export class JobsModule {}
