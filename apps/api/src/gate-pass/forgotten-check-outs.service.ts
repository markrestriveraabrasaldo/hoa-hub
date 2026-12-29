import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, eq, inArray, lte } from 'drizzle-orm';
import { HoaScope } from '../auth/hoa-scope.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { passes, visits } from './gate-pass.schema.js';

/** Closes the visits that nobody checked out before their pass ended (gate-check spec, "Forgotten check-out"). */
@Injectable()
export class ForgottenCheckOutsService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('forgotten_check_outs', () => this.close(new Date()));
  }

  /** Until this runs, `visitsOf` already shows such a visit as closed. */
  async close(now: Date): Promise<void> {
    const closed = await this.scope.runAcrossHoas((tx) =>
      tx
        .update(visits)
        .set({ status: 'closed_no_checkout', updatedAt: now })
        .where(
          and(
            eq(visits.status, 'in'),
            inArray(
              visits.passId,
              tx.select({ id: passes.id }).from(passes).where(lte(passes.endsAt, now)),
            ),
          ),
        )
        .returning({ id: visits.id }),
    );
    if (closed.length > 0) {
      this.logger.event('visits_closed', { count: closed.length });
    }
  }
}
