import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { accounts, hoas, lots, memberships } from '../auth/auth.schema.js';
import { featureIsOn } from '../auth/hoa-features.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { AppConfig } from '../config/app-config.js';
import { EmailSender } from '../email/email-sender.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { lockSettings } from './dues-settings.service.js';
import {
  type Day,
  dayIn,
  dayOfMonth,
  daysBefore,
  hourIn,
  monthAfter,
  monthOf,
} from './hoa-calendar.js';
import { applyCredit, paidByCharge } from './ledger.js';
import { tellInApp } from './payment-mailer.service.js';
import { billsOverdueEmail, noDuesAmountEmail, type OverdueBill } from './payment-emails.js';
import { charges, duesSettings, lotDuesOverrides } from './payments.schema.js';

/** From the billing spec, "Overdue bills". */
const MAX_REMINDERS = 3;
const DAYS_BETWEEN_REMINDERS = 7;
/** Reminders go out in the morning, not at midnight when the day begins. */
const REMIND_FROM_HOUR = 8;
const BILLS_PER_INSERT = 500;

interface DueReminder {
  readonly lotId: number;
  readonly lotName: string;
  readonly hoaName: string;
  readonly currency: string;
  readonly emails: readonly string[];
  readonly accountIds: readonly number[];
  readonly bills: readonly (OverdueBill & {
    readonly id: number;
    readonly remindersSent: number;
    readonly lastRemindedOn: Day | null;
  })[];
}

/**
 * Makes the monthly bills on the 1st and reminds lots of overdue ones, each
 * HOA in its own time zone (design Decision 10). Runs every hour, so a run
 * that failed is tried again within the hour. It is safe to run twice or late
 * (API-14).
 */
@Injectable()
export class BillingJobService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly config: AppConfig,
    private readonly emailSender: EmailSender,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('billing', () => this.run(new Date()));
  }

  /** One HOA at a time, so trouble in one does not stop the others. */
  async run(now: Date): Promise<void> {
    const all = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({ hoaId: hoas.id })
        .from(hoas)
        // The months of an HOA with its dues off are never billed: see `skipMonthsOff`.
        .where(featureIsOn(hoas.id, 'dues'))
        .orderBy(asc(hoas.id)),
    );
    for (const { hoaId } of all) {
      try {
        await this.makeBills(hoaId, now);
      } catch (error) {
        this.logger.error('monthly_bills_failed', error, { hoaId });
      }
      try {
        await this.remind(hoaId, now);
      } catch (error) {
        this.logger.error('overdue_reminders_failed', error, { hoaId });
      }
    }
  }

  private async makeBills(hoaId: number, now: Date): Promise<void> {
    const missing = await this.scope.run(hoaId, async (data) => {
      const settings = await lockSettings(data);
      const { monthlyAmount, timeZone, dueDay } = settings;
      const billedThrough = settings.billedThrough ?? '';
      const thisMonth = monthOf(dayIn(timeZone, now));
      if (billedThrough >= thisMonth) {
        return undefined;
      }

      await data.tx
        .update(duesSettings)
        .set({ billedThrough: thisMonth })
        .where(data.owns(duesSettings));
      if (monthlyAmount === null) {
        const [hoa] = await data.tx
          .select({ name: hoas.name })
          .from(hoas)
          .where(eq(hoas.id, hoaId));
        return {
          month: thisMonth,
          billedThrough,
          hoaName: hoa?.name ?? '',
          admins: await emailsOf(data, eq(memberships.role, 'hoa_admin')),
        };
      }
      let count = 0;
      // More than one month only if the job did not run for that long.
      for (let month = monthAfter(billedThrough); month <= thisMonth; month = monthAfter(month)) {
        count += await billMonth(data, { month, monthlyAmount, timeZone, dueDay });
      }
      await applyCredit(data);
      this.logger.event('monthly_bills_made', { hoaId, count });
      return undefined;
    });
    if (missing === undefined || missing.admins.length === 0) {
      return;
    }

    const { admins, month, hoaName, billedThrough } = missing;
    const sent = await this.sendToAll(admins, (email) =>
      noDuesAmountEmail(email, this.config.appUrl, { hoaId, hoaName, month }),
    );
    if (!sent) {
      // Nobody was told, so the next run tries again. Not if an admin set the
      // amount in the meantime: that made this month count as billed.
      await this.scope.run(hoaId, (data) =>
        data.tx
          .update(duesSettings)
          .set({ billedThrough })
          .where(data.owns(duesSettings, isNull(duesSettings.monthlyAmount))),
      );
    }
  }

  private async remind(hoaId: number, now: Date): Promise<void> {
    const due = await this.scope.run(hoaId, (data) => takeDueReminders(data, now));
    for (const { emails, accountIds, lotId, bills, ...about } of due) {
      const sent = await this.sendToAll(emails, (email) =>
        billsOverdueEmail(email, this.config.appUrl, { hoaId, ...about, bills }),
      );
      if (sent) {
        const [oldest] = bills;
        await this.scope.run(hoaId, (data) =>
          tellInApp(data, accountIds, {
            kind: 'bills_overdue',
            bills: bills.length,
            amount: bills.reduce((sum, bill) => sum + bill.unpaid, 0),
            currency: about.currency,
            dueOn: oldest?.dueOn ?? '',
          }),
        );
        this.logger.event('overdue_reminder_sent', { hoaId, lotId, count: bills.length });
      } else {
        // Nobody was told, so it does not count and the next run tries again.
        await this.scope.run(hoaId, async (data) => {
          for (const { id, remindersSent, lastRemindedOn } of bills) {
            await data.tx
              .update(charges)
              .set({ remindersSent, lastRemindedOn })
              .where(data.owns(charges, eq(charges.id, id)));
          }
        });
      }
    }
  }

  /** Whether at least one of them was sent. */
  private async sendToAll(
    emails: readonly string[],
    write: (email: string) => Parameters<EmailSender['send']>[0],
  ): Promise<boolean> {
    let sent = false;
    for (const email of emails) {
      try {
        await this.emailSender.send(write(email));
        sent = true;
      } catch (error) {
        this.logger.error('billing_email_not_sent', error);
      }
    }
    return sent;
  }
}

/** Bills every lot that was on the list when the month began, vacant or not. */
async function billMonth(
  data: HoaData,
  {
    month,
    monthlyAmount,
    timeZone,
    dueDay,
  }: { month: Day; monthlyAmount: number; timeZone: string; dueDay: number },
): Promise<number> {
  const { tx, hoaId } = data;
  const custom = tx
    .selectDistinctOn([lotDuesOverrides.lotId], {
      lotId: lotDuesOverrides.lotId,
      monthlyAmount: lotDuesOverrides.monthlyAmount,
    })
    .from(lotDuesOverrides)
    .where(data.owns(lotDuesOverrides, lte(lotDuesOverrides.startsOn, month)))
    .orderBy(lotDuesOverrides.lotId, desc(lotDuesOverrides.startsOn))
    .as('custom');
  const billed = await tx
    .select({ lotId: lots.id, custom: custom.monthlyAmount })
    .from(lots)
    .leftJoin(custom, eq(custom.lotId, lots.id))
    .where(
      data.owns(lots, sql`(${lots.createdAt} AT TIME ZONE ${timeZone})::date <= ${month}::date`),
    );

  let count = 0;
  for (let start = 0; start < billed.length; start += BILLS_PER_INSERT) {
    const made = await tx
      .insert(charges)
      .values(
        billed.slice(start, start + BILLS_PER_INSERT).map((lot) => ({
          hoaId,
          lotId: lot.lotId,
          kind: 'monthly_dues' as const,
          month,
          amount: lot.custom ?? monthlyAmount,
          dueOn: dayOfMonth(month, dueDay),
        })),
      )
      // A lot that already has this month's bill keeps it.
      .onConflictDoNothing({ target: [charges.lotId, charges.month] })
      .returning({ id: charges.id });
    count += made.length;
  }
  return count;
}

/**
 * The overdue bills to write about now, by lot, already marked as reminded so
 * that two runs at once send one email. A lot without members waits.
 */
async function takeDueReminders(data: HoaData, now: Date): Promise<DueReminder[]> {
  const { tx, hoaId } = data;
  const [settings] = await tx.select().from(duesSettings).where(data.owns(duesSettings));
  if (settings === undefined || hourIn(settings.timeZone, now) < REMIND_FROM_HOUR) {
    return [];
  }
  const today = dayIn(settings.timeZone, now);
  const isTime = and(
    lt(charges.dueOn, today),
    lt(charges.remindersSent, MAX_REMINDERS),
    or(
      isNull(charges.lastRemindedOn),
      lte(charges.lastRemindedOn, daysBefore(today, DAYS_BETWEEN_REMINDERS)),
    ),
  );
  const paid = paidByCharge(data);
  const unpaid = sql`${charges.amount} - coalesce(${paid.paid}, 0)`.mapWith(Number);
  const bills = await tx
    .select({
      id: charges.id,
      lotId: charges.lotId,
      lotName: lots.name,
      month: charges.month,
      description: charges.description,
      dueOn: charges.dueOn,
      unpaid,
      remindersSent: charges.remindersSent,
      lastRemindedOn: charges.lastRemindedOn,
    })
    .from(charges)
    .innerJoin(lots, eq(lots.id, charges.lotId))
    .leftJoin(paid, eq(paid.chargeId, charges.id))
    .where(data.owns(charges, isTime, gt(unpaid, 0)))
    .orderBy(asc(charges.dueOn), asc(charges.id));
  if (bills.length === 0) {
    return [];
  }

  const members = await tx
    .select({ lotId: memberships.lotId, accountId: accounts.id, email: accounts.email })
    .from(memberships)
    .innerJoin(accounts, eq(accounts.id, memberships.accountId))
    .where(
      data.owns(
        memberships,
        eq(memberships.role, 'hoa_member'),
        eq(memberships.status, 'active'),
        inArray(
          memberships.lotId,
          bills.map(({ lotId }) => lotId),
        ),
      ),
    );
  const lived = new Set(members.map(({ lotId }) => lotId));
  const told = bills.filter(({ lotId }) => lived.has(lotId));
  if (told.length === 0) {
    return [];
  }
  const taken = await tx
    .update(charges)
    .set({ remindersSent: sql`${charges.remindersSent} + 1`, lastRemindedOn: today })
    .where(
      data.owns(
        charges,
        inArray(
          charges.id,
          told.map(({ id }) => id),
        ),
        isTime,
      ),
    )
    .returning({ id: charges.id });
  const takenIds = new Set(taken.map(({ id }) => id));
  const [hoa] = await tx.select({ name: hoas.name }).from(hoas).where(eq(hoas.id, hoaId));

  const byLot = new Map<number, DueReminder>();
  for (const { lotId, lotName, ...bill } of told.filter(({ id }) => takenIds.has(id))) {
    const lot = byLot.get(lotId) ?? {
      lotId,
      lotName,
      hoaName: hoa?.name ?? '',
      currency: settings.currency,
      emails: members.filter((member) => member.lotId === lotId).map(({ email }) => email),
      accountIds: members
        .filter((member) => member.lotId === lotId)
        .map(({ accountId }) => accountId),
      bills: [],
    };
    byLot.set(lotId, { ...lot, bills: [...lot.bills, bill] });
  }
  return [...byLot.values()];
}

async function emailsOf(data: HoaData, who: ReturnType<typeof eq>): Promise<string[]> {
  const rows = await data.tx
    .select({ email: accounts.email })
    .from(memberships)
    .innerJoin(accounts, eq(accounts.id, memberships.accountId))
    .where(data.owns(memberships, who, eq(memberships.status, 'active')));
  return rows.map(({ email }) => email);
}
