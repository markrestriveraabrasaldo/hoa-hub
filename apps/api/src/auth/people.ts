import { and, count, eq, inArray, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { accounts, lots, type MembershipRole, memberships, type Residency } from './auth.schema.js';
import { ERASED_NAME } from './erased.js';
import type { OwnerData } from './hoa-scope.js';

/** Someone who belongs to an HOA or an estate or was removed from it, with their personal details. */
export interface PersonView {
  readonly id: number;
  readonly name: string;
  /** Empty once erased, like the phone. */
  readonly email: string | null;
  readonly phone: string | null;
  readonly role: MembershipRole;
  /** The resident's lot. Admins and guards have none. */
  readonly lotName: string | null;
  readonly residency: Residency | null;
  /** Empty while they still belong to the HOA. */
  readonly removedAt: Date | null;
  readonly erased: boolean;
  /** For a removed person: whether they are in the HOA again, or an admin has their new request. */
  readonly isBack: boolean;
}

/** A removed person's newer place in the same HOA or estate. There is one at most. */
const newer = alias(memberships, 'newer');

/** This HOA erased them, whose account may live on in another one, or the account itself is erased. */
const isErased = sql<boolean>`(${accounts.erasedAt} IS NOT NULL OR ${memberships.erasedAt} IS NOT NULL)`;

// An erased account holds the words that stand in for the name.
const shownName = sql<string>`CASE WHEN ${accounts.erasedAt} IS NULL AND ${memberships.erasedAt} IS NOT NULL THEN ${ERASED_NAME} ELSE ${accounts.name} END`;

/** The columns of `PersonView`. Only for the person, their HOA's admins and the audited support view. */
const personColumns = {
  id: memberships.id,
  name: shownName,
  email: sql<string | null>`CASE WHEN NOT ${isErased} THEN ${accounts.email} END`,
  phone: sql<string | null>`CASE WHEN NOT ${isErased} THEN ${accounts.phone} END`,
  role: memberships.role,
  lotName: lots.name,
  residency: memberships.residency,
  removedAt:
    sql<Date | null>`CASE WHEN ${memberships.status} = 'removed' THEN ${memberships.updatedAt} END`.mapWith(
      memberships.updatedAt,
    ),
  erased: isErased,
  isBack: sql<boolean>`${newer.id} IS NOT NULL AND (${newer.status} = 'active' OR ${accounts.emailVerified})`,
};

/** Those who belong to this HOA or did. Someone who only asked to join is not one of them. */
export function peopleOf(data: OwnerData, ...also: (SQL | undefined)[]): SQL {
  return data.owns(memberships, inArray(memberships.status, ['active', 'removed']), ...also);
}

/**
 * Matches a person whose name and lot together hold every word of the search,
 * as the list shows them: nobody finds an erased person by their old name.
 */
export function personMatches(search: string): SQL | undefined {
  const words = search.split(/\s+/).filter((word) => word !== '');
  const shown = sql`lower(concat_ws(' ', ${shownName}, ${lots.name}))`;
  return and(...words.map((word) => sql`position(lower(${word}) in ${shown}) > 0`));
}

/** How many people `selectPeople` finds without a limit. */
export async function countPeople(data: OwnerData, ...also: (SQL | undefined)[]): Promise<number> {
  const [found] = await data.tx
    .select({ total: count() })
    .from(memberships)
    .innerJoin(accounts, eq(accounts.id, memberships.accountId))
    .leftJoin(lots, and(eq(lots.id, memberships.lotId), eq(lots.hoaId, memberships.hoaId)))
    .where(peopleOf(data, ...also));
  return found?.total ?? 0;
}

/** People of this HOA. Add an order and a limit. */
export function selectPeople(data: OwnerData, ...also: (SQL | undefined)[]) {
  return data.tx
    .select(personColumns)
    .from(memberships)
    .innerJoin(accounts, eq(accounts.id, memberships.accountId))
    .leftJoin(lots, and(eq(lots.id, memberships.lotId), eq(lots.hoaId, memberships.hoaId)))
    .leftJoin(
      newer,
      and(
        eq(memberships.status, 'removed'),
        eq(newer.accountId, memberships.accountId),
        or(eq(newer.hoaId, memberships.hoaId), eq(newer.estateId, memberships.estateId)),
        inArray(newer.status, ['active', 'pending']),
      ),
    )
    .where(peopleOf(data, ...also))
    .$dynamic();
}
