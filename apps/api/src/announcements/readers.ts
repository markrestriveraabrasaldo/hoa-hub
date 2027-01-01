import { and, eq, gte, inArray, isNull, lt, or, type SQL, sql } from 'drizzle-orm';
import { accounts, type HoaRole, memberships } from '../auth/auth.schema.js';
import type { HoaData } from '../auth/hoa-scope.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { type Day, dayIn } from '../payments/hoa-calendar.js';
import { notifications } from '../notifications/notifications.schema.js';
import { type Audience, announcements } from './announcements.schema.js';

/** The roles that see a post for this audience. Guards never see one for residents only. */
export function rolesOf(audience: Audience): readonly HoaRole[] {
  return audience === 'everyone'
    ? ['hoa_admin', 'hoa_member', 'security']
    : ['hoa_admin', 'hoa_member'];
}

/** Which posts someone with this role may see at all. */
export function forRole(role: HoaRole): SQL | undefined {
  return role === 'security' ? eq(announcements.audience, 'everyone') : undefined;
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
export function readableBy(role: HoaRole, today: Day): SQL | undefined {
  return role === 'hoa_admin' ? undefined : and(forRole(role), showing(today));
}

/** What day it is where the HOA is. */
export async function todayIn(data: HoaData, now: Date): Promise<Day> {
  return dayIn((await billingBasics(data)).timeZone, now);
}

/** The active people of the HOA who may see a post for this audience today. */
export function isReaderOf(data: HoaData, audience: Audience | SQL): SQL {
  const roles =
    typeof audience === 'string'
      ? inArray(memberships.role, [...rolesOf(audience)])
      : sql`(${memberships.role} <> 'security' OR ${audience} = 'everyone')`;
  return data.owns(memberships, eq(memberships.status, 'active'), roles);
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
export function newsIsReadable(role: HoaRole, today: Day): SQL {
  return sql`(${notifications.news} ->> 'kind' <> 'announcement' OR EXISTS (
    SELECT 1 FROM ${announcements}
    WHERE ${announcements.id} = (${notifications.news} ->> 'announcementId')::bigint
      AND ${announcements.hoaId} = ${notifications.hoaId}
      AND ${readableBy(role, today) ?? sql`true`}
  ))`;
}
