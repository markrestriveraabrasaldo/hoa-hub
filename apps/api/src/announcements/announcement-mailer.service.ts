import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, asc, eq, isNotNull, lte, type SQL, sql } from 'drizzle-orm';
import { accounts, HOA_ROLES, hoas, memberships } from '../auth/auth.schema.js';
import { featureIsOn, hasFeature } from '../auth/hoa-features.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { AppConfig } from '../config/app-config.js';
import { type EmailMessage, EmailSender } from '../email/email-sender.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { notifications } from '../notifications/notifications.schema.js';
import { announcementEmail } from './announcement-emails.js';
import { announcements } from './announcements.schema.js';
import { isLocked, showing, todayIn } from './readers.js';
import { StopLinks } from './stop-links.js';

const MINUTE_MS = 60 * 1000;
/** Long enough for the first try to end, and short enough for the next hourly run. */
const RETRY_AFTER_MS = 30 * MINUTE_MS;
/** An email this old helps nobody any more. */
const GIVE_UP_AFTER_MS = 3 * 24 * 60 * MINUTE_MS;
const BATCH = 200;

/** When the hourly job may try an email that was not sent at once. */
export function emailAfter(now: Date): Date {
  return new Date(now.getTime() + RETRY_AFTER_MS);
}

/** The notifications that are about an announcement. The gate-pass module emails only its own. */
export const IS_ANNOUNCEMENT: SQL = sql`${notifications.news} ->> 'kind' = 'announcement'`;

/**
 * Emails Important announcements, one person at a time (design Decision 6).
 * The rows to email are notifications that the post saved in its own
 * transaction. Each is checked again just before it is sent.
 */
@Injectable()
export class AnnouncementMailerService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly emailSender: EmailSender,
    private readonly stopLinks: StopLinks,
    private readonly config: AppConfig,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  private sending: Promise<void> = Promise.resolve();

  onModuleInit(): void {
    this.jobs.everyHour('announcement_emails', () => this.retry(new Date()));
  }

  /**
   * Sends the emails of a post without anyone waiting for them, one after the
   * other, and after those of the post before it. The hourly job tries again
   * whatever was not sent.
   */
  sendSoon(hoaId: number, ids: readonly number[], now = new Date()): void {
    this.sending = this.sending
      .then(() => this.sendAll(hoaId, ids, now))
      .catch((error: unknown) => {
        this.logger.error('announcement_emails_not_sent', error, { hoaId });
      });
  }

  /** Done when everything that `sendSoon` was given has been tried. */
  whenSent(): Promise<void> {
    return this.sending;
  }

  /** The same, for a caller that waits until all were tried. */
  async sendAll(hoaId: number, ids: readonly number[], now: Date): Promise<void> {
    for (const id of ids) {
      if (await this.take(hoaId, id, now, isNotNull(notifications.emailAfter))) {
        await this.sendOne(hoaId, id, now);
      }
    }
  }

  /** Tries again what waits, and gives up on what is older than 3 days. Emails of an HOA that has announcements off wait. */
  async retry(now: Date): Promise<void> {
    const due = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({
          id: notifications.id,
          hoaId: notifications.hoaId,
          createdAt: notifications.createdAt,
        })
        .from(notifications)
        .where(
          and(
            IS_ANNOUNCEMENT,
            lte(notifications.emailAfter, now),
            featureIsOn(notifications.hoaId, 'announcements'),
          ),
        )
        .orderBy(asc(notifications.emailAfter))
        .limit(BATCH),
    );
    for (const { id, hoaId, createdAt } of due) {
      if (hoaId === null) {
        continue;
      }
      if (now.getTime() - createdAt.getTime() > GIVE_UP_AFTER_MS) {
        await this.stopEmailing(hoaId, id);
        this.logger.warn('announcement_email_given_up', { notificationId: id });
      } else if (await this.take(hoaId, id, now, lte(notifications.emailAfter, now))) {
        await this.sendOne(hoaId, id, now);
      }
    }
  }

  /** Whether this run may send it. A second run at the same moment may not. */
  private take(hoaId: number, id: number, now: Date, isDue: SQL): Promise<boolean> {
    return this.scope.run(hoaId, async (data) => {
      const taken = await data.tx
        .update(notifications)
        .set({ emailAfter: emailAfter(now) })
        .where(data.owns(notifications, eq(notifications.id, id), IS_ANNOUNCEMENT, isDue))
        .returning({ id: notifications.id });
      return taken.length > 0;
    });
  }

  /** It never fails: the post is already saved, and the job tries again. The log holds ids only. */
  private async sendOne(hoaId: number, id: number, now: Date): Promise<void> {
    try {
      const found = await this.scope.run(hoaId, (data) => this.findEmail(data, id, now));
      if (found === 'wait') {
        return;
      }
      if (found !== undefined) {
        await this.emailSender.send(found);
        this.logger.event('announcement_email_sent', { notificationId: id });
      }
      await this.stopEmailing(hoaId, id);
    } catch (error) {
      this.logger.error('announcement_email_not_sent', error, { notificationId: id });
    }
  }

  /**
   * What to send. Nothing when the person is no longer an active member, is
   * locked, has stopped these emails or may no longer see the post, or when
   * the post was deleted or has ended. While the HOA has announcements off,
   * the email waits.
   */
  private async findEmail(
    data: HoaData,
    id: number,
    now: Date,
  ): Promise<EmailMessage | 'wait' | undefined> {
    if (!(await hasFeature(data, 'announcements'))) {
      return 'wait';
    }
    const today = await todayIn(data, now);
    const [found] = await data.tx
      .select({
        email: accounts.email,
        membershipId: memberships.id,
        role: memberships.role,
        hoaName: hoas.name,
        postId: announcements.id,
        title: announcements.title,
        text: announcements.body,
        audience: announcements.audience,
        isShowing: sql<boolean>`${showing(today)}`,
      })
      .from(notifications)
      .innerJoin(
        announcements,
        data.owns(
          announcements,
          sql`${announcements.id} = (${notifications.news} ->> 'announcementId')::bigint`,
        ),
      )
      .innerJoin(
        memberships,
        data.owns(
          memberships,
          eq(memberships.accountId, notifications.accountId),
          eq(memberships.status, 'active'),
          eq(memberships.announcementEmailsOff, false),
        ),
      )
      .innerJoin(accounts, and(eq(accounts.id, memberships.accountId), sql`NOT ${isLocked(now)}`))
      .innerJoin(hoas, eq(hoas.id, notifications.hoaId))
      .where(data.owns(notifications, eq(notifications.id, id), IS_ANNOUNCEMENT));
    const role = HOA_ROLES.find((one) => one === found?.role);
    if (
      found === undefined ||
      role === undefined ||
      !found.isShowing ||
      (role === 'security' && found.audience !== 'everyone')
    ) {
      return undefined;
    }
    return announcementEmail(
      found.email,
      { id: found.postId, title: found.title, text: found.text },
      {
        hoaName: found.hoaName,
        appUrl: this.config.appUrl,
        stopToken: this.stopLinks.tokenFor(found.membershipId),
      },
    );
  }

  private async stopEmailing(hoaId: number, id: number): Promise<void> {
    await this.scope.run(hoaId, (data) =>
      data.tx
        .update(notifications)
        .set({ emailAfter: null })
        .where(data.owns(notifications, eq(notifications.id, id))),
    );
  }
}
