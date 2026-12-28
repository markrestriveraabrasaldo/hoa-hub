import { PgBoss } from 'pg-boss';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadAppConfig } from '../config/app-config.js';
import { AppLogger } from '../logging/app-logger.js';
import { PgBossScheduledJobs } from './pg-boss-scheduled-jobs.js';

const JOB = 'test-job';
const config = loadAppConfig();

describe('work on a schedule', () => {
  // Another copy of the scheduler, to look at the queue from outside.
  const outside = new PgBoss({ connectionString: config.databaseUrl, max: 1, schedule: false });

  afterEach(async () => {
    await outside.unschedule(JOB);
    await outside.deleteQueue(JOB);
    await outside.stop({ graceful: false });
  });

  it('is on the schedule once, every hour, and runs when its turn comes', async () => {
    const work = vi.fn<() => Promise<void>>(() => Promise.resolve());
    const jobs = new PgBossScheduledJobs(config, new AppLogger());
    jobs.everyHour(JOB, work);
    await jobs.onApplicationBootstrap();
    await outside.start();

    try {
      await expect(outside.getSchedules(JOB)).resolves.toMatchObject([{ cron: '0 * * * *' }]);
      expect(work).not.toHaveBeenCalled();

      await outside.send(JOB);
      await vi.waitFor(
        () => {
          expect(work).toHaveBeenCalledOnce();
        },
        { timeout: 10_000, interval: 100 },
      );
    } finally {
      await jobs.onApplicationShutdown();
    }
  }, 20_000);
});
