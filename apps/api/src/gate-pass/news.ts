import { and, desc, eq, or, type SQL, sql } from 'drizzle-orm';
import { accounts, lots } from '../auth/auth.schema.js';
import { HoaData, type OwnerData } from '../auth/hoa-scope.js';
import { billingBasics, USUAL_TIME_ZONE } from '../payments/dues-settings.service.js';
import { gateEvents, passes, type RefusalReason } from './gate-pass.schema.js';
import {
  type GateNews,
  type MoneyNews,
  notifications,
  type SiteNews,
} from '../notifications/notifications.schema.js';

interface Told {
  readonly id: number;
  readonly at: Date;
  /** The person has not opened their notifications since. */
  readonly isNew: boolean;
}

/** What someone was told, about a gate, about money or about the public pages. */
export type News = PassNews | (Told & MoneyNews) | (Told & SiteNews);

/** News of a gate or a pass with everything there is to say about it. What does not fit its `kind` is empty. */
export interface PassNews extends Told {
  readonly kind: GateNews['kind'];
  readonly gate: string | null;
  /** Only for `scans_paused`. A member is never told who the guard was. */
  readonly guard: string | null;
  readonly passId: number | null;
  readonly visitorName: string | null;
  readonly people: number | null;
  readonly lotName: string | null;
  readonly startsAt: Date | null;
  /** Why a guard refused entry. The note says what `other` was. */
  readonly reason: RefusalReason | null;
  readonly note: string | null;
  /** Why an admin rejected the pass. */
  readonly rejectionReason: string | null;
}

const idIn = (key: string): SQL => sql`(${notifications.news} ->> ${sql.raw(`'${key}'`)})::bigint`;

/** Notifications of this HOA or estate, the newest first, with the names as they are now. */
export async function readNews(
  data: OwnerData,
  which: SQL,
  { limit, offset }: { readonly limit: number; readonly offset: number },
): Promise<News[]> {
  const rows = await data.tx
    .select({
      id: notifications.id,
      news: notifications.news,
      at: notifications.createdAt,
      isNew: sql<boolean>`${notifications.seenAt} IS NULL`,
      eventGate: gateEvents.gateName,
      guard: sql<string | null>`CASE WHEN ${accounts.erasedAt} IS NULL THEN ${accounts.name} END`,
      passId: passes.id,
      visitorName: passes.visitorName,
      people: passes.people,
      lotName: lots.name,
      startsAt: passes.startsAt,
      reason: gateEvents.reason,
      note: gateEvents.note,
      rejectionReason: passes.rejectionReason,
    })
    .from(notifications)
    // The ids come from the notification's own JSON, so each row must also be of its HOA.
    .leftJoin(
      gateEvents,
      and(eq(gateEvents.id, idIn('gateEventId')), eq(gateEvents.hoaId, notifications.hoaId)),
    )
    .leftJoin(
      passes,
      and(
        or(eq(passes.id, gateEvents.passId), eq(passes.id, idIn('passId'))),
        eq(passes.hoaId, notifications.hoaId),
      ),
    )
    .leftJoin(lots, and(eq(lots.id, passes.lotId), eq(lots.hoaId, notifications.hoaId)))
    .leftJoin(accounts, eq(accounts.id, idIn('guardAccountId')))
    .where(data.owns(notifications, which))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit)
    .offset(offset);
  return rows.map(({ news, eventGate, ...row }) =>
    isAboutMoney(news) || news.kind === 'pages_changed'
      ? { id: row.id, at: row.at, isNew: row.isNew, ...news }
      : {
          ...row,
          kind: news.kind,
          gate: news.kind === 'scans_paused' ? news.gateName : eventGate,
        },
  );
}

/** Only news about money has an amount. */
function isAboutMoney(news: GateNews | MoneyNews | SiteNews): news is MoneyNews {
  return 'amount' in news;
}

/** Only news of a gate or a pass says which gate. */
export function isPassNews(news: News): news is PassNews {
  return 'gate' in news;
}

/** Where the HOA or the estate is, for the times in what it tells people. */
export async function timeZoneOf({ tx, owner }: OwnerData): Promise<string> {
  return owner.hoaId === null
    ? USUAL_TIME_ZONE
    : (await billingBasics(new HoaData(tx, owner.hoaId))).timeZone;
}
