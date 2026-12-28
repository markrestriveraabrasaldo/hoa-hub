import { and, eq, inArray, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { accounts, lots, type MembershipRole, memberships, type Residency } from './auth.schema.js';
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

/** The columns of `PersonView`. Only for the person, their HOA's admins and the audited support view. */
const personColumns = {
  id: memberships.id,
  name: accounts.name,
  email: sql<string | null>`CASE WHEN ${accounts.erasedAt} IS NULL THEN ${accounts.email} END`,
  phone: accounts.phone,
  role: memberships.role,
  lotName: lots.name,
  residency: memberships.residency,
  removedAt:
    sql<Date | null>`CASE WHEN ${memberships.status} = 'removed' THEN ${memberships.updatedAt} END`.mapWith(
      memberships.updatedAt,
    ),
  erased: sql<boolean>`${accounts.erasedAt} IS NOT NULL`,
  isBack: sql<boolean>`${newer.id} IS NOT NULL AND (${newer.status} = 'active' OR ${accounts.emailVerified})`,
};

/** Those who belong to this HOA or did. Someone who only asked to join is not one of them. */
export function peopleOf(data: OwnerData, ...also: (SQL | undefined)[]): SQL {
  return data.owns(memberships, inArray(memberships.status, ['active', 'removed']), ...also);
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
