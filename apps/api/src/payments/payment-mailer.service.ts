import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, asc, eq, lte } from 'drizzle-orm';
import { accounts, hoas, lots, memberships } from '../auth/auth.schema.js';
import { featureIsOn } from '../auth/hoa-features.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { AppConfig } from '../config/app-config.js';
import { EmailSender } from '../email/email-sender.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { type MoneyNews, notifications } from '../notifications/notifications.schema.js';
import { paymentNewsEmail } from './payment-emails.js';
import { paymentEmails, type PaymentNews } from './payments.schema.js';

const MINUTE_MS = 60 * 1000;
/** Long enough for the first try to end, and short enough for the next hourly run. */
const RETRY_AFTER_MS = 30 * MINUTE_MS;
/** News this old helps nobody any more, and the app has shown it all along. */
const GIVE_UP_AFTER_MS = 3 * 24 * 60 * MINUTE_MS;
const BATCH = 200;

/** The emails to send once the transaction that saved them is done. */
export interface SavedEmails {
  readonly hoaId: number;
  readonly ids: readonly number[];
}

/** Tells the members of a lot what happened to their money (design Decision 12). */
@Injectable()
export class PaymentMailerService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly config: AppConfig,
    private readonly emailSender: EmailSender,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('payment_emails', () => this.retry(new Date()));
  }

  /**
   * Sends what `saveNews` saved. It never fails: the money is already
   * recorded, and the hourly job tries again whatever was not sent.
   */
  async send({ hoaId, ids }: SavedEmails): Promise<void> {
    await Promise.all(ids.map((id) => this.sendOne(hoaId, id)));
  }

  async retry(now: Date): Promise<void> {
    const due = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({
          id: paymentEmails.id,
          hoaId: paymentEmails.hoaId,
          createdAt: paymentEmails.createdAt,
        })
        .from(paymentEmails)
        .where(and(lte(paymentEmails.retryAfter, now), featureIsOn(paymentEmails.hoaId, 'dues')))
        .orderBy(asc(paymentEmails.retryAfter))
        .limit(BATCH),
    );
    for (const { id, hoaId, createdAt } of due) {
      if (now.getTime() - createdAt.getTime() > GIVE_UP_AFTER_MS) {
        await this.forget(hoaId, id);
        this.logger.warn('payment_email_given_up', { hoaId, paymentEmailId: id });
      } else if (await this.take(hoaId, id, now)) {
        await this.sendOne(hoaId, id);
      }
    }
  }

  /** Whether this run may send it. A second run at the same moment may not. */
  private take(hoaId: number, id: number, now: Date): Promise<boolean> {
    return this.scope.run(hoaId, async (data) => {
      const taken = await data.tx
        .update(paymentEmails)
        .set({ retryAfter: new Date(now.getTime() + RETRY_AFTER_MS) })
        .where(
          data.owns(paymentEmails, eq(paymentEmails.id, id), lte(paymentEmails.retryAfter, now)),
        )
        .returning({ id: paymentEmails.id });
      return taken.length > 0;
    });
  }

  private async sendOne(hoaId: number, id: number): Promise<void> {
    try {
      const message = await this.scope.run(hoaId, (data) => findEmail(data, id));
      if (message !== undefined) {
        const { email, ...about } = message;
        await this.emailSender.send(
          paymentNewsEmail(email, this.config.appUrl, { hoaId, ...about }),
        );
      }
      await this.forget(hoaId, id);
    } catch (error) {
      this.logger.error('payment_email_not_sent', error, { hoaId, paymentEmailId: id });
    }
  }

  private async forget(hoaId: number, id: number): Promise<void> {
    await this.scope.run(hoaId, (data) =>
      data.tx.delete(paymentEmails).where(data.owns(paymentEmails, eq(paymentEmails.id, id))),
    );
  }
}

/**
 * Saves an email and a message in the app for each active member of the lot,
 * in the transaction that it is about.
 */
export async function saveNews(
  data: HoaData,
  lotId: number,
  news: PaymentNews,
): Promise<SavedEmails> {
  const members = await data.tx
    .select({ accountId: memberships.accountId })
    .from(memberships)
    .where(livesIn(data, lotId));
  if (members.length === 0) {
    return { hoaId: data.hoaId, ids: [] };
  }
  await tellInApp(
    data,
    members.map(({ accountId }) => accountId),
    inApp(news),
  );
  const retryAfter = new Date(Date.now() + RETRY_AFTER_MS);
  const saved = await data.tx
    .insert(paymentEmails)
    .values(
      members.map(({ accountId }) => ({ hoaId: data.hoaId, lotId, accountId, news, retryAfter })),
    )
    .returning({ id: paymentEmails.id });
  return { hoaId: data.hoaId, ids: saved.map(({ id }) => id) };
}

/** Puts it under Notifications in the app. Its email is sent another way, so no job sends one for it. */
export async function tellInApp(
  data: HoaData,
  accountIds: readonly number[],
  news: MoneyNews,
): Promise<void> {
  if (accountIds.length > 0) {
    await data.tx
      .insert(notifications)
      .values(accountIds.map((accountId) => ({ ...data.owner, accountId, news })));
  }
}

/** The same news without the reason, which the page of the payment has. */
function inApp(news: PaymentNews): MoneyNews {
  const { currency } = news;
  switch (news.kind) {
    case 'payment_approved': {
      const { kind, paymentId, claimed, received } = news;
      return { kind, paymentId, amount: received, claimed, currency };
    }
    case 'payment_rejected':
    case 'payment_reversed': {
      const { kind, paymentId, amount } = news;
      return { kind, paymentId, amount, currency };
    }
    case 'refund_recorded':
    case 'refund_reversed':
    default:
      return { kind: news.kind, amount: news.amount, currency };
  }
}

/** What to send, or nothing when the person left the lot in the meantime. */
async function findEmail(data: HoaData, id: number) {
  const [found] = await data.tx
    .select({
      email: accounts.email,
      hoaName: hoas.name,
      lotName: lots.name,
      news: paymentEmails.news,
    })
    .from(paymentEmails)
    .innerJoin(lots, eq(lots.id, paymentEmails.lotId))
    .innerJoin(hoas, eq(hoas.id, paymentEmails.hoaId))
    .innerJoin(accounts, eq(accounts.id, paymentEmails.accountId))
    .innerJoin(
      memberships,
      and(eq(memberships.accountId, paymentEmails.accountId), livesIn(data, paymentEmails.lotId)),
    )
    .where(data.owns(paymentEmails, eq(paymentEmails.id, id)));
  return found;
}

function livesIn(data: HoaData, lotId: number | typeof paymentEmails.lotId) {
  return data.owns(
    memberships,
    eq(memberships.lotId, lotId),
    eq(memberships.role, 'hoa_member'),
    eq(memberships.status, 'active'),
  );
}
