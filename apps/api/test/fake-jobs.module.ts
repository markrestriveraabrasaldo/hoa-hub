import { Global, Module } from '@nestjs/common';
import { type Job, ScheduledJobs } from '../src/jobs/scheduled-jobs.js';

/** Stands in for the scheduler in tests. It remembers the jobs and runs none by itself. */
export class FakeScheduledJobs extends ScheduledJobs {
  readonly hourly = new Map<string, Job>();

  override everyHour(name: string, job: Job): void {
    this.hourly.set(name, job);
  }
}

/** In place of `JobsModule` in every test but the scheduler's own. */
@Global()
@Module({
  providers: [FakeScheduledJobs, { provide: ScheduledJobs, useExisting: FakeScheduledJobs }],
  exports: [ScheduledJobs],
})
export class FakeJobsModule {}
