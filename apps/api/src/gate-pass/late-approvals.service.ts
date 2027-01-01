import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, eq, lte } from 'drizzle-orm';
import { hoasWithout } from '../auth/hoa-features.js';
import { HoaScope } from '../auth/hoa-scope.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { passes } from './gate-pass.schema.js';
import { NotificationsService, notifyLate } from './notifications.service.js';
import { approvableUntil } from './pass-status.js';

/** Tells whoever made a pass that nobody approved it before it started (passes spec, "Not approved in time"). */
@Injectable()
export class LateApprovalsService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly jobs: ScheduledJobs,
    private readonly notifications: NotificationsService,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('late_approvals', () => this.close(new Date()));
  }

  /**
   * Until this runs, `statusAt` already shows such a pass as not approved. Writing it down keeps it to one message.
   * It is not in the audit trail: nobody did it, and the list in Decision 13 leaves it out.
   */
  async close(now: Date): Promise<void> {
    const saved = await this.scope.runAcrossHoas(async (tx) => {
      const late = await tx
        .update(passes)
        .set({ status: 'not_approved', updatedAt: now })
        .where(and(eq(passes.status, 'waiting_approval'), lte(approvableUntil, now)))
        .returning({
          passId: passes.id,
          hoaId: passes.hoaId,
          accountId: passes.createdByAccountId,
        });
      // Nobody is told about a pass of an HOA that has them off.
      const without = await hoasWithout(tx, 'gate_passes');
      return notifyLate(
        tx,
        late.filter(({ hoaId }) => !without.has(hoaId)),
      );
    });
    for (const alerts of saved) {
      this.notifications.sendSoon(alerts);
    }
    if (saved.length > 0) {
      this.logger.event('passes_not_approved', { count: saved.length });
    }
  }
}
