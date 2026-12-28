import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { AppConfig } from '../config/app-config.js';
import { AppLogger } from '../logging/app-logger.js';
import { type Job, ScheduledJobs } from './scheduled-jobs.js';

const EVERY_HOUR = '0 * * * *';
const STOP_WITHIN_MS = 10_000;

/**
 * `ScheduledJobs` on pg-boss, which keeps its schedule and its queue in our
 * own database, in a schema named `pgboss` that it creates itself. With
 * several copies of the backend running, each hour's job still runs once.
 */
@Injectable()
export class PgBossScheduledJobs
  extends ScheduledJobs
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly jobs = new Map<string, Job>();
  private readonly boss: PgBoss;

  constructor(
    config: AppConfig,
    private readonly logger: AppLogger,
  ) {
    super();
    // A few connections of its own. The jobs' work uses the app's pool.
    this.boss = new PgBoss({ connectionString: config.databaseUrl, max: 2 });
    // Without a listener, a dropped connection would stop the app.
    this.boss.on('error', (error) => {
      this.logger.error('scheduled_jobs_error', error);
    });
  }

  override everyHour(name: string, job: Job): void {
    this.jobs.set(name, job);
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.boss.start();
    for (const [name, job] of this.jobs) {
      await this.boss.createQueue(name);
      await this.boss.work(name, () => this.runLogged(name, job));
      await this.boss.schedule(name, EVERY_HOUR);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.boss.stop({ graceful: true, timeout: STOP_WITHIN_MS });
  }

  private async runLogged(name: string, job: Job): Promise<void> {
    try {
      await job();
    } catch (error) {
      this.logger.error('scheduled_job_failed', error, { job: name });
      // pg-boss marks the run as failed and tries it again.
      throw error;
    }
  }
}
