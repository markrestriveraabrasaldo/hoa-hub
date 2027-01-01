import { and, eq, gte, isNull, lt, ne, or, type SQL, sql } from 'drizzle-orm';
import { accounts, type HoaRole, lots, memberships } from '../auth/auth.schema.js';
import type { HoaData } from '../auth/hoa-scope.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { type Day, dayIn } from '../payments/hoa-calendar.js';
import { notifications } from '../notifications/notifications.schema.js';
import { announcementPlaces, announcements } from './announcements.schema.js';

/** Who reads: their role, and their place in the HOA, which has the lot of a member. */
export interface Reader {
  readonly role: HoaRole;
  readonly membershipId: number;
}

/**
 * Whether this lot is in one of the places of a post, as the lot is now
 * (add-posts-for-phases-and-blocks, Decisions 3 and 4). A post for places that
 * has none reaches no lot.
 */
function isInPlaceOf(lotId: SQL): SQL {
  return sql`EXISTS (
    SELECT 1 FROM ${announcementPlaces}
    INNER JOIN ${lots} ON ${lots.hoaId} = ${announcementPlaces.hoaId}
      AND ${lots.areaId} IS NOT DISTINCT FROM ${announcementPlaces.areaId}
      AND (${announcementPlaces.block} IS NULL OR ${announcementPlaces.block} = ${lots.block})
    WHERE ${announcementPlaces.announcementId} = ${announcements.id}
      AND ${lots.id} = ${lotId}
  )`;
}

/** Which posts this reader may see at all. Guards never see one for residents only. */
export function forReader({ role, membershipId }: Reader): SQL | undefined {
  if (role === 'hoa_admin') {
    return undefined;
  }
  if (role === 'security') {
    return or(eq(announcements.audience, 'everyone'), eq(announcements.guardsSee, true));
  }
  const ownLot = sql`(SELECT ${memberships.lotId} FROM ${memberships} WHERE ${memberships.id} = ${membershipId})`;
  return or(ne(announcements.audience, 'places'), isInPlaceOf(ownLot));
}

/** Posts that show today: not ended by hand, and the end date has not passed in the HOA's time (Decision 8). */
export function showing(today: Day): SQL {
  const notOver = or(isNull(announcements.endsOn), gte(announcements.endsOn, today));
  return and(isNull(announcements.endedAt), notOver) ?? isNull(announcements.endedAt);
}

/** Posts that no longer show. Only admins find them. */
export function ended(today: Day): SQL {
  return sql`(${announcements.endedAt} IS NOT NULL OR coalesce(${lt(announcements.endsOn, today)}, false))`;
}

/**
 * The one rule for what a reader gets (Decision 2): the list, one post, its
 * photo, the bell and the emails all ask here. Admins also reach what has ended.
 */
export function readableBy(reader: Reader, today: Day): SQL | undefined {
  return reader.role === 'hoa_admin' ? undefined : and(forReader(reader), showing(today));
}

/** What day it is where the HOA is. */
export async function todayIn(data: HoaData, now: Date): Promise<Day> {
  return dayIn((await billingBasics(data)).timeZone, now);
}

/** The active people of the HOA who may see a post for everyone, or for residents only. */
export function isReaderOf(data: HoaData, audience: 'everyone' | 'residents'): SQL {
  return data.owns(
    memberships,
    eq(memberships.status, 'active'),
    audience === 'residents' ? ne(memberships.role, 'security') : undefined,
  );
}

/** The active residents who may see the post of the query around this. */
export function isResidentOfPost(data: HoaData): SQL {
  return data.owns(
    memberships,
    eq(memberships.status, 'active'),
    eq(memberships.role, 'hoa_member'),
    or(ne(announcements.audience, 'places'), isInPlaceOf(sql`${memberships.lotId}`)),
  );
}

/** All the active people who may see the post of the query around this: the same rule as `forReader`, for everyone at once. */
export function isReaderOfPost(data: HoaData): SQL {
  return data.owns(
    memberships,
    eq(memberships.status, 'active'),
    or(
      eq(memberships.role, 'hoa_admin'),
      isResidentOfPost(data),
      and(
        eq(memberships.role, 'security'),
        or(eq(announcements.audience, 'everyone'), eq(announcements.guardsSee, true)),
      ),
    ),
  );
}

/** Whether password sign-in to the account is blocked right now. Such a person gets no email. */
export function isLocked(now: Date): SQL {
  return sql`coalesce(${accounts.lockedUntil} > ${now}, false)`;
}

/**
 * For the bell: news of a post only while the person may see that post now, so
 * news of a post that was deleted, has ended or is not for them does not show
 * (Decision 2). Other news passes.
 */
export function newsIsReadable(reader: Reader, today: Day): SQL {
  return sql`(${notifications.news} ->> 'kind' <> 'announcement' OR EXISTS (
    SELECT 1 FROM ${announcements}
    WHERE ${announcements.id} = (${notifications.news} ->> 'announcementId')::bigint
      AND ${announcements.hoaId} = ${notifications.hoaId}
      AND ${readableBy(reader, today) ?? sql`true`}
  ))`;
}
