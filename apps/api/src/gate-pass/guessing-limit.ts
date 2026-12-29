import { and, desc, eq, lt, sql } from 'drizzle-orm';
import type { Transaction } from '../auth/hoa-scope.js';
import { wrongScans } from './gate-pass.schema.js';

/** From the gate-check spec, "Guessing protection". */
const WRONG_SCANS_ALLOWED = 10;
const MINUTES = 5;

/**
 * How many minutes scanning is still paused for this guard, or 0. It counts by
 * guard and not by sign-in, so signing out and in again does not start afresh.
 *
 * Scans of one guard queue here until their transaction ends, so many sent at
 * once cannot slip past the count.
 */
export async function minutesPaused(tx: Transaction, accountId: number): Promise<number> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`scans:${String(accountId)}`}, 0))`,
  );
  await tx
    .delete(wrongScans)
    .where(lt(wrongScans.createdAt, sql`now() - make_interval(mins => ${MINUTES})`));
  const [pause] = await tx
    .select({
      minutes:
        sql`ceil(${MINUTES} - extract(epoch FROM now() - ${wrongScans.createdAt}) / 60)`.mapWith(
          Number,
        ),
    })
    .from(wrongScans)
    .where(and(eq(wrongScans.accountId, accountId), eq(wrongScans.pauses, true)))
    .orderBy(desc(wrongScans.createdAt))
    .limit(1);
  return pause === undefined ? 0 : Math.max(pause.minutes, 1);
}

/** Counts a scan that found no pass. Gives back how many minutes scanning is paused by it, or 0. */
export async function countWrongScan(tx: Transaction, accountId: number): Promise<number> {
  const before = await tx.$count(wrongScans, eq(wrongScans.accountId, accountId));
  const pauses = before >= WRONG_SCANS_ALLOWED;
  await tx.insert(wrongScans).values({ accountId, pauses });
  return pauses ? MINUTES : 0;
}
