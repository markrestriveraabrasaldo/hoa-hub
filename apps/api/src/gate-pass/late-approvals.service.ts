import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, eq, lte } from 'drizzle-orm';
import { HoaData, HoaScope } from '../auth/hoa-scope.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { passes } from './gate-pass.schema.js';
import {
  NotificationsService,
  notifyMaker,
  type SavedNotifications,
} from './notifications.service.js';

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

  /** Until this runs, `statusAt` already shows such a pass as not approved. Writing it down keeps it to one message. */
  async close(now: Date): Promise<void> {
    const saved = await this.scope.runAcrossHoas(async (tx) => {
      const late = await tx
        .update(passes)
        .set({ status: 'not_approved', updatedAt: now })
        .where(and(eq(passes.status, 'waiting_approval'), lte(passes.startsAt, now)))
        .returning({
          passId: passes.id,
          hoaId: passes.hoaId,
          accountId: passes.createdByAccountId,
        });
      const alerts: SavedNotifications[] = [];
      for (const { passId, hoaId, accountId } of late) {
        alerts.push(
          await notifyMaker(new HoaData(tx, hoaId), accountId, {
            kind: 'pass_not_approved',
            passId,
          }),
        );
      }
      return alerts;
    });
    for (const alerts of saved) {
      this.notifications.sendSoon(alerts);
    }
    if (saved.length > 0) {
      this.logger.event('passes_not_approved', { count: saved.length });
    }
  }
}
