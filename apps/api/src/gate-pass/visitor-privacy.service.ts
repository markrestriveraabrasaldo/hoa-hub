import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, asc, inArray, isNotNull, lte, ne, or, sql } from 'drizzle-orm';
import { HoaScope, type Transaction } from '../auth/hoa-scope.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import {
  ERASED_VISITOR,
  gateEvents,
  idChecks,
  logbookEntries,
  passes,
  visits,
} from './gate-pass.schema.js';
import { notifications } from '../notifications/notifications.schema.js';

const ERASED_AFTER_DAYS = 90;
const DELETED_AFTER_YEARS = 1;
/** Passes deleted in one run. The rest is for the next hour. */
const BATCH = 1000;

/**
 * Forgets visitors (add-gate-pass, Decision 11): who they were 90 days after
 * their pass ended, and the whole visit after 1 year. A visit from the logbook
 * has no pass, so its days count from when the visitor came in.
 */
@Injectable()
export class VisitorPrivacyService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('visitor_privacy', () => this.forget(new Date()));
  }

  async forget(now: Date): Promise<void> {
    const deleted = await this.scope.runAcrossHoas((tx) => deleteOld(tx, yearsBefore(now)));
    const erased = await this.scope.runAcrossHoas((tx) => eraseVisitors(tx, daysBefore(now)));
    if (deleted > 0 || erased > 0) {
      this.logger.event('visitors_forgotten', { deleted, erased });
    }
  }
}

function daysBefore(now: Date): Date {
  const day = new Date(now);
  day.setUTCDate(day.getUTCDate() - ERASED_AFTER_DAYS);
  return day;
}

function yearsBefore(now: Date): Date {
  const day = new Date(now);
  day.setUTCFullYear(day.getUTCFullYear() - DELETED_AFTER_YEARS);
  return day;
}

/** Leaves the lot, gates, times, guards and ID types. Gives back how many visitors it was about. */
async function eraseVisitors(tx: Transaction, until: Date): Promise<number> {
  const ended = lte(passes.endsAt, until);
  const erased = await tx
    .update(passes)
    .set({
      visitorName: ERASED_VISITOR,
      note: null,
      plateNumber: null,
      // What an admin wrote can name the visitor.
      rejectionReason: null,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        ended,
        or(
          ne(passes.visitorName, ERASED_VISITOR),
          isNotNull(passes.note),
          isNotNull(passes.plateNumber),
          isNotNull(passes.rejectionReason),
        ),
      ),
    )
    .returning({ id: passes.id });
  // What a guard wrote about a refusal can say who the visitor was.
  await tx
    .update(gateEvents)
    .set({ note: null })
    .where(
      and(
        isNotNull(gateEvents.note),
        inArray(gateEvents.passId, tx.select({ id: passes.id }).from(passes).where(ended)),
      ),
    );
  const fromLogbook = await tx
    .update(logbookEntries)
    .set({ visitorName: ERASED_VISITOR })
    .where(and(lte(logbookEntries.cameInAt, until), ne(logbookEntries.visitorName, ERASED_VISITOR)))
    .returning({ id: logbookEntries.id });
  return erased.length + fromLogbook.length;
}

/** The passes with everything that points to them. Gives back how many passes and logbook visits there were. */
async function deleteOld(tx: Transaction, until: Date): Promise<number> {
  const fromLogbook = await tx
    .delete(logbookEntries)
    .where(lte(logbookEntries.cameInAt, until))
    .returning({ id: logbookEntries.id });
  const old = await tx
    .select({ id: passes.id })
    .from(passes)
    .where(lte(passes.endsAt, until))
    .orderBy(asc(passes.endsAt))
    .limit(BATCH);
  if (old.length === 0) {
    return fromLogbook.length;
  }
  const ids = old.map(({ id }) => id);
  const events = tx
    .select({ id: gateEvents.id })
    .from(gateEvents)
    .where(inArray(gateEvents.passId, ids));
  await tx
    .delete(notifications)
    .where(
      or(
        inArray(sql`(${notifications.news} ->> 'passId')::bigint`, ids),
        inArray(sql`(${notifications.news} ->> 'gateEventId')::bigint`, events),
      ),
    );
  await tx.delete(idChecks).where(inArray(idChecks.gateEventId, events));
  await tx.delete(gateEvents).where(inArray(gateEvents.passId, ids));
  await tx.delete(visits).where(inArray(visits.passId, ids));
  await tx.delete(passes).where(inArray(passes.id, ids));
  return ids.length + fromLogbook.length;
}
