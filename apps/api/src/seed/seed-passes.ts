import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { accounts, lots, memberships } from '../auth/auth.schema.js';
import type { Transaction } from '../auth/hoa-scope.js';
import { gateEvents, gates, passes, visits } from '../gate-pass/gate-pass.schema.js';
import { notifications } from '../notifications/notifications.schema.js';
import { SEED_PASSES } from './seed-data.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** Passes that are over, so the history has something to show. Their codes never worked. */
export async function seedPasses(tx: Transaction, now: Date): Promise<number> {
  let added = 0;
  for (const { by, visitorName, type, people, daysAgo, isCancelled, events } of SEED_PASSES) {
    const [member] = await tx
      .select({
        accountId: accounts.id,
        hoaId: lots.hoaId,
        lotId: lots.id,
      })
      .from(memberships)
      .innerJoin(accounts, eq(accounts.id, memberships.accountId))
      .innerJoin(lots, eq(lots.id, memberships.lotId))
      .where(and(eq(accounts.name, by), eq(memberships.role, 'hoa_member')));
    if (member === undefined) {
      // A test can seed fewer HOAs.
      continue;
    }
    const { hoaId, lotId, accountId } = member;
    const startsAt = new Date(now.getTime() - daysAgo * DAY);
    const at = (minutes: number): Date => new Date(startsAt.getTime() + minutes * MINUTE);
    const [pass] = await tx
      .insert(passes)
      .values({
        hoaId,
        lotId,
        createdByAccountId: accountId,
        visitorName,
        type,
        people,
        multiDay: false,
        startsAt,
        endsAt: at(6 * 60),
        status: isCancelled ? 'cancelled' : 'active',
        codeSeed: randomUUID(),
        linkTokenHash: randomUUID(),
        backupCodeHash: randomUUID(),
        createdAt: at(-60),
      })
      .returning({ id: passes.id });
    added += 1;
    if (events.length === 0) {
      continue;
    }
    const hasLeft = events.some(({ kind }) => kind === 'check_out');
    const [visit] = await tx
      .insert(visits)
      .values({
        hoaId,
        passId: pass?.id ?? 0,
        day: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(startsAt),
        status: hasLeft ? 'out' : 'closed_no_checkout',
      })
      .returning({ id: visits.id });
    for (const { kind, gate, guard, after } of events) {
      const [place] = await tx
        .select({ gateId: gates.id, guardAccountId: accounts.id })
        .from(gates)
        .innerJoin(accounts, eq(accounts.name, guard))
        .where(eq(gates.name, gate));
      if (place === undefined) {
        throw new Error(`Seed data has a visit at a gate or by a guard it does not have: ${gate}`);
      }
      const [event] = await tx
        .insert(gateEvents)
        .values({
          hoaId,
          passId: pass?.id ?? 0,
          visitId: visit?.id ?? 0,
          ...place,
          gateName: gate,
          kind,
          createdAt: at(after),
        })
        .returning({ id: gateEvents.id });
      // As the gate would have told them. The email went long ago.
      await tx.insert(notifications).values({
        hoaId,
        accountId,
        news: {
          kind: kind === 'check_in' ? 'checked_in' : 'checked_out',
          gateEventId: event?.id ?? 0,
        },
        createdAt: at(after),
      });
    }
  }
  return added;
}
