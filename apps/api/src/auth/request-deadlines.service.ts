import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, eq, inArray, isNull, lte, or } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import { EmailSender } from '../email/email-sender.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { requestsWaitingEmail } from './auth-emails.js';
import { accounts, hoas, memberships } from './auth.schema.js';
import { type HoaData, HoaScope } from './hoa-scope.js';

/** From the membership spec, "Request left waiting". */
const REMIND_AFTER_DAYS = 3;
const EXPIRE_AFTER_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Reminds an HOA's admins of requests that have waited 3 days, and ends the
 * ones that have waited 30. Runs every hour and is safe to run twice or late
 * (API-14): a request is reminded about once and expires once.
 */
@Injectable()
export class RequestDeadlinesService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly config: AppConfig,
    private readonly emailSender: EmailSender,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('join-request-deadlines', () => this.run(new Date()));
  }

  /** One HOA at a time, so trouble in one does not stop the others. */
  async run(now: Date): Promise<void> {
    const remindBefore = daysBefore(now, REMIND_AFTER_DAYS);
    const expireBefore = daysBefore(now, EXPIRE_AFTER_DAYS);
    // Across HOAs only to learn which ones to visit.
    const due = await this.scope.runAcrossHoas((tx) =>
      tx
        .selectDistinct({ hoaId: hoas.id })
        .from(memberships)
        .innerJoin(hoas, eq(hoas.id, memberships.hoaId))
        .where(
          and(
            eq(memberships.status, 'pending'),
            or(
              lte(memberships.createdAt, expireBefore),
              and(lte(memberships.createdAt, remindBefore), isNull(memberships.remindedAt)),
            ),
          ),
        ),
    );
    for (const { hoaId } of due) {
      try {
        await this.expire(hoaId, expireBefore);
        await this.remind(hoaId, remindBefore, now);
      } catch (error) {
        this.logger.error('join_request_deadlines_failed', error, { hoaId });
      }
    }
  }

  private async expire(hoaId: number, before: Date): Promise<void> {
    const expired = await this.scope.run(hoaId, (data) =>
      data.tx
        .update(memberships)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(
          data.owns(
            memberships,
            eq(memberships.status, 'pending'),
            lte(memberships.createdAt, before),
          ),
        )
        .returning({ id: memberships.id }),
    );
    if (expired.length > 0) {
      this.logger.event('join_requests_expired', { hoaId, count: expired.length });
    }
  }

  private async remind(hoaId: number, before: Date, now: Date): Promise<void> {
    const reminder = await this.scope.run(hoaId, async (data) => {
      const admins = await adminsOf(data);
      if (admins.length === 0) {
        // Nobody to tell yet. The request is looked at again in an hour.
        return undefined;
      }
      // Marked before the emails go out, so two runs at once send one reminder.
      const requests = await data.tx
        .update(memberships)
        .set({ remindedAt: now })
        .from(accounts)
        .where(
          data.owns(
            memberships,
            eq(memberships.status, 'pending'),
            isNull(memberships.remindedAt),
            lte(memberships.createdAt, before),
            eq(accounts.id, memberships.accountId),
            // Admins do not see a request until its email is verified.
            eq(accounts.emailVerified, true),
          ),
        )
        .returning({ id: memberships.id });
      const [hoa] = await data.tx.select({ name: hoas.name }).from(hoas).where(eq(hoas.id, hoaId));
      return { admins, ids: requests.map(({ id }) => id), hoaName: hoa?.name ?? '' };
    });
    if (reminder === undefined || reminder.ids.length === 0) {
      return;
    }

    const { admins, ids, hoaName } = reminder;
    let sent = 0;
    for (const email of admins) {
      try {
        await this.emailSender.send(
          requestsWaitingEmail(email, this.config.appUrl, { hoaId, hoaName, count: ids.length }),
        );
        sent += 1;
      } catch (error) {
        this.logger.error('join_request_reminder_not_sent', error, { hoaId });
      }
    }
    if (sent === 0) {
      // Nobody was told, so the next run tries again.
      await this.scope.run(hoaId, (data) =>
        data.tx
          .update(memberships)
          .set({ remindedAt: null })
          .where(data.owns(memberships, inArray(memberships.id, ids))),
      );
      return;
    }
    this.logger.event('join_request_reminder_sent', { hoaId, count: ids.length });
  }
}

async function adminsOf(data: HoaData): Promise<string[]> {
  const rows = await data.tx
    .select({ email: accounts.email })
    .from(memberships)
    .innerJoin(accounts, eq(accounts.id, memberships.accountId))
    .where(
      data.owns(memberships, eq(memberships.role, 'hoa_admin'), eq(memberships.status, 'active')),
    );
  return rows.map(({ email }) => email);
}

function daysBefore(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}
