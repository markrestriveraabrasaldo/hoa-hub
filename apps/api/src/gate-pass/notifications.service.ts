import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, asc, eq, lte } from 'drizzle-orm';
import { accounts, estates, hoas, lots, memberships } from '../auth/auth.schema.js';
import { HoaData, HoaScope, type Owner, type OwnerData } from '../auth/hoa-scope.js';
import { AppConfig } from '../config/app-config.js';
import { type EmailMessage, EmailSender } from '../email/email-sender.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { gateEventEmail, scansPausedEmail } from './gate-emails.js';
import { gateEvents, type GateNews, notifications, passes } from './gate-pass.schema.js';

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

/** Emails what happened at a gate to the people it concerns (Decision 9). */
@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly emailSender: EmailSender,
    private readonly config: AppConfig,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('gate_emails', () => this.retry(new Date()));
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
        .where(lte(notifications.emailAfter, now))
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
): Promise<SavedNotifications> {
  return save(data, [accountId], news);
}

async function save(
  data: OwnerData,
  accountIds: readonly number[],
  news: GateNews,
): Promise<SavedNotifications> {
  if (accountIds.length === 0) {
    return { owner: data.owner, ids: [] };
  }
  const emailAfter = new Date(Date.now() + RETRY_AFTER_MS);
  const saved = await data.tx
    .insert(notifications)
    .values(accountIds.map((accountId) => ({ ...data.owner, accountId, news, emailAfter })))
    .returning({ id: notifications.id });
  return { owner: data.owner, ids: saved.map(({ id }) => id) };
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
      news: notifications.news,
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
  if (found === undefined) {
    return undefined;
  }
  const { email, role, news } = found;
  const ownerName = found.hoaName ?? found.estateName ?? '';
  if (news.kind === 'scans_paused') {
    const [guard] = await data.tx
      .select({ name: accounts.name })
      .from(accounts)
      .where(eq(accounts.id, news.guardAccountId));
    return scansPausedEmail(email, {
      ownerName,
      gateName: news.gateName,
      guardName: guard?.name ?? 'A guard',
    });
  }
  if (data.owner.hoaId === null) {
    throw new Error('Only an HOA has passes, so an estate has no news about one.');
  }
  const hoa = new HoaData(data.tx, data.owner.hoaId);
  const [event] = await hoa.tx
    .select({
      passId: passes.id,
      visitorName: passes.visitorName,
      lotName: lots.name,
      kind: gateEvents.kind,
      at: gateEvents.createdAt,
      gateName: gateEvents.gateName,
      reason: gateEvents.reason,
      note: gateEvents.note,
    })
    .from(gateEvents)
    .innerJoin(passes, eq(passes.id, gateEvents.passId))
    .innerJoin(lots, eq(lots.id, passes.lotId))
    .where(hoa.owns(gateEvents, eq(gateEvents.id, news.gateEventId)));
  if (event === undefined) {
    return undefined;
  }
  const { passId, ...about } = event;
  const { timeZone } = await billingBasics(hoa);
  // An admin has their own page for a pass.
  const page = role === 'hoa_admin' ? 'gate-passes' : 'passes';
  return gateEventEmail(email, `${appUrl}/${page}/${String(passId)}`, {
    ...about,
    timeZone,
    hoaName: ownerName,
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
