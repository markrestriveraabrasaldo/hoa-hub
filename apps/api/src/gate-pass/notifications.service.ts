import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, asc, eq, isNull, lte, not, notInArray, or, type SQL, sql } from 'drizzle-orm';
import { IS_ANNOUNCEMENT } from '../announcements/announcement-mailer.service.js';
import { newsIsReadable } from '../announcements/readers.js';
import type { Page, PageInput } from '../auth/auth-input.js';
import { accounts, estates, hoas, memberships } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { featureIsOn } from '../auth/hoa-features.js';
import {
  type HoaData,
  HoaScope,
  type Owner,
  type OwnerData,
  type Transaction,
} from '../auth/hoa-scope.js';
import { NewThings } from '../auth/new-things.js';
import { AppConfig } from '../config/app-config.js';
import { type EmailMessage, EmailSender } from '../email/email-sender.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { newsEmail } from './gate-emails.js';
import {
  type GateNews,
  type MoneyNews,
  notifications,
} from '../notifications/notifications.schema.js';
import { type Day, dayIn } from '../payments/hoa-calendar.js';
import { isPassNews, type News, readNews, timeZoneOf } from './news.js';

const MINUTE_MS = 60 * 1000;
/** Long enough for the first try to end, and short enough for the next hourly run. */
const RETRY_AFTER_MS = 30 * MINUTE_MS;
/** An email this old helps nobody any more. */
const GIVE_UP_AFTER_MS = 3 * 24 * 60 * MINUTE_MS;
const BATCH = 200;

/** The notifications to email once the transaction that saved them is done. */
export interface SavedNotifications {
  readonly owner: Owner;
  readonly ids: readonly number[];
}

export interface NewsList extends Page<News> {
  readonly timeZone: string;
}

/** Tells people what happened with their passes and at their gates, in the app and by email (Decision 9). */
@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly emailSender: EmailSender,
    private readonly config: AppConfig,
    private readonly jobs: ScheduledJobs,
    private readonly newThings: NewThings,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('gate_emails', () => this.retry(new Date()));
    this.newThings.countWith((caller) => this.countNew(caller));
  }

  /** What the caller was told, the newest first. Never anyone else's. */
  list(caller: Caller, { page, pageSize }: PageInput, now = new Date()): Promise<NewsList> {
    return this.scope.runForOwner(caller, async (data) => {
      const own = shownTo(caller, await todayFor(data, caller, now));
      return {
        items: await readNews(data, own, { limit: pageSize, offset: (page - 1) * pageSize }),
        total: await data.tx.$count(notifications, data.owns(notifications, own)),
        timeZone: await timeZoneOf(data),
      };
    });
  }

  /** How many of them came since the caller last looked. */
  countNew(caller: Caller, now = new Date()): Promise<number> {
    return this.scope.runForOwner(caller, async (data) =>
      data.tx.$count(notifications, newTo(data, caller, await todayFor(data, caller, now))),
    );
  }

  /** The caller has seen the list up to this one. What came after it stays new. */
  async markSeen(caller: Caller, upToId: number, now = new Date()): Promise<void> {
    await this.scope.runForOwner(caller, async (data) =>
      data.tx
        .update(notifications)
        .set({ seenAt: now })
        .where(
          and(
            newTo(data, caller, await todayFor(data, caller, now)),
            lte(notifications.id, upToId),
          ),
        ),
    );
  }

  /**
   * Sends the emails without anyone waiting for them, so a slow email service
   * never holds up a gate. The hourly job tries again whatever was not sent.
   */
  sendSoon({ owner, ids }: SavedNotifications): void {
    for (const id of ids) {
      void this.sendOne(owner, id);
    }
  }

  async retry(now: Date): Promise<void> {
    const due = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({
          id: notifications.id,
          hoaId: notifications.hoaId,
          estateId: notifications.estateId,
          createdAt: notifications.createdAt,
        })
        .from(notifications)
        .where(
          and(
            lte(notifications.emailAfter, now),
            // The announcements module emails its own.
            not(IS_ANNOUNCEMENT),
            or(isNull(notifications.hoaId), featureIsOn(notifications.hoaId, 'gate_passes')),
          ),
        )
        .orderBy(asc(notifications.emailAfter))
        .limit(BATCH),
    );
    for (const { id, hoaId, estateId, createdAt } of due) {
      const owner = ownerOf(hoaId, estateId);
      if (now.getTime() - createdAt.getTime() > GIVE_UP_AFTER_MS) {
        await this.stopEmailing(owner, id);
        this.logger.warn('gate_email_given_up', { notificationId: id });
      } else if (await this.take(owner, id, now)) {
        await this.sendOne(owner, id);
      }
    }
  }

  /** Whether this run may send it. A second run at the same moment may not. */
  private take(owner: Owner, id: number, now: Date): Promise<boolean> {
    return this.scope.runAs(owner, async (data) => {
      const taken = await data.tx
        .update(notifications)
        .set({ emailAfter: new Date(now.getTime() + RETRY_AFTER_MS) })
        .where(
          data.owns(notifications, eq(notifications.id, id), lte(notifications.emailAfter, now)),
        )
        .returning({ id: notifications.id });
      return taken.length > 0;
    });
  }

  /** It never fails: what happened is already saved. */
  private async sendOne(owner: Owner, id: number): Promise<void> {
    try {
      const found = await this.scope.runAs(owner, (data) =>
        findEmail(data, id, this.config.appUrl),
      );
      if (found !== undefined) {
        await this.emailSender.send(found);
      }
      await this.stopEmailing(owner, id);
    } catch (error) {
      this.logger.error('gate_email_not_sent', error, { notificationId: id });
    }
  }

  private async stopEmailing(owner: Owner, id: number): Promise<void> {
    await this.scope.runAs(owner, (data) =>
      data.tx
        .update(notifications)
        .set({ emailAfter: null })
        .where(data.owns(notifications, eq(notifications.id, id))),
    );
  }
}

function newTo(data: OwnerData, caller: Caller, today: Day | undefined) {
  return data.owns(notifications, shownTo(caller, today), isNull(notifications.seenAt));
}

/** What day it is in the caller's HOA, for the end dates of announcements. Nothing where there are none. */
async function todayFor(data: OwnerData, caller: Caller, now: Date): Promise<Day | undefined> {
  return caller.membership?.features.includes('announcements') === true
    ? dayIn(await timeZoneOf(data), now)
    : undefined;
}

const NEWS_OF_DUES = {
  payment_approved: true,
  payment_rejected: true,
  payment_reversed: true,
  refund_recorded: true,
  refund_reversed: true,
  bills_overdue: true,
} as const satisfies Record<MoneyNews['kind'], true>;
const NEWS_OF_PASSES = {
  scans_paused: true,
  checked_in: true,
  checked_out: true,
  entry_refused: true,
  pass_approved: true,
  pass_rejected: true,
  pass_not_approved: true,
} as const satisfies Record<GateNews['kind'], true>;

/**
 * The caller's own, without those about a feature that is off in their HOA.
 * They are back when it is on. News of an announcement shows only while the
 * caller may see that post.
 */
function shownTo({ accountId, membership }: Caller, today: Day | undefined): SQL {
  const own = eq(notifications.accountId, accountId);
  if (membership === undefined) {
    return own;
  }
  const hidden = [
    ...(membership.features.includes('dues') ? [] : Object.keys(NEWS_OF_DUES)),
    ...(membership.features.includes('gate_passes') ? [] : Object.keys(NEWS_OF_PASSES)),
    ...(today === undefined ? ['announcement'] : []),
  ];
  return (
    and(
      own,
      notInArray(sql`${notifications.news} ->> 'kind'`, hidden),
      today === undefined
        ? undefined
        : newsIsReadable({ role: membership.role, membershipId: membership.id }, today),
    ) ?? own
  );
}

/** Saves a notification for each admin of this HOA or estate, in the transaction that it is about. */
export async function notifyAdmins(data: OwnerData, news: GateNews): Promise<SavedNotifications> {
  const admins = await data.tx
    .select({ accountId: memberships.accountId })
    .from(memberships)
    .where(
      data.owns(
        memberships,
        eq(memberships.role, data.owner.hoaId === null ? 'estate_admin' : 'hoa_admin'),
        eq(memberships.status, 'active'),
      ),
    );
  return save(
    data,
    admins.map(({ accountId }) => accountId),
    news,
  );
}

/** The same for the person who made a pass: nobody else at the lot is told (passes spec, "Member notifications"). */
export function notifyMaker(
  data: HoaData,
  accountId: number,
  news: GateNews,
  { byEmail = true }: { readonly byEmail?: boolean } = {},
): Promise<SavedNotifications> {
  return save(data, [accountId], news, byEmail);
}

/** Tells the makers of these passes, of any HOA, that nobody approved them in time. */
export async function notifyLate(
  tx: Transaction,
  late: readonly { readonly passId: number; readonly hoaId: number; readonly accountId: number }[],
): Promise<SavedNotifications[]> {
  if (late.length === 0) {
    return [];
  }
  const emailAfter = new Date(Date.now() + RETRY_AFTER_MS);
  const saved = await tx
    .insert(notifications)
    .values(
      late.map(({ passId, hoaId, accountId }) => ({
        hoaId,
        accountId,
        news: { kind: 'pass_not_approved' as const, passId },
        emailAfter,
      })),
    )
    .returning({ id: notifications.id, hoaId: notifications.hoaId });
  return saved.map(({ id, hoaId }) => ({ owner: ownerOf(hoaId, null), ids: [id] }));
}

async function save(
  data: OwnerData,
  accountIds: readonly number[],
  news: GateNews,
  byEmail = true,
): Promise<SavedNotifications> {
  if (accountIds.length === 0) {
    return { owner: data.owner, ids: [] };
  }
  const emailAfter = byEmail ? new Date(Date.now() + RETRY_AFTER_MS) : null;
  const saved = await data.tx
    .insert(notifications)
    .values(accountIds.map((accountId) => ({ ...data.owner, accountId, news, emailAfter })))
    .returning({ id: notifications.id });
  return { owner: data.owner, ids: byEmail ? saved.map(({ id }) => id) : [] };
}

/** What to send, or nothing when the person left the HOA or the estate in the meantime. */
async function findEmail(
  data: OwnerData,
  id: number,
  appUrl: string,
): Promise<EmailMessage | undefined> {
  const [found] = await data.tx
    .select({
      email: accounts.email,
      role: memberships.role,
      hoaName: hoas.name,
      estateName: estates.name,
    })
    .from(notifications)
    .innerJoin(accounts, eq(accounts.id, notifications.accountId))
    .innerJoin(
      memberships,
      and(
        eq(memberships.accountId, notifications.accountId),
        data.owns(memberships, eq(memberships.status, 'active')),
      ),
    )
    .leftJoin(hoas, eq(hoas.id, notifications.hoaId))
    .leftJoin(estates, eq(estates.id, notifications.estateId))
    .where(data.owns(notifications, eq(notifications.id, id)));
  const [news] = await readNews(data, eq(notifications.id, id), { limit: 1, offset: 0 });
  // News about money has its emails in the payments module.
  if (found === undefined || news === undefined || !isPassNews(news)) {
    return undefined;
  }
  const { email, role } = found;
  return newsEmail(email, news, {
    ownerName: found.hoaName ?? found.estateName ?? '',
    timeZone: await timeZoneOf(data),
    // An admin has their own page for a pass.
    passList: role === 'hoa_admin' ? '/gate-passes' : '/passes',
    appUrl,
    hoaId: data.owner.hoaId,
  });
}

function ownerOf(hoaId: number | null, estateId: number | null): Owner {
  if (hoaId !== null) {
    return { hoaId, estateId: null };
  }
  if (estateId !== null) {
    return { hoaId: null, estateId };
  }
  // The table refuses such a row.
  throw new Error('A notification belongs to an HOA or an estate.');
}
