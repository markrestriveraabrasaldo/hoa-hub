import { Injectable } from '@nestjs/common';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { AUDIT_ACTIONS } from './audit.js';
import type { Page, PageInput } from './auth-input.js';
import {
  accounts,
  auditEntries,
  invites,
  lots,
  type MembershipRole,
  memberships,
  type Residency,
} from './auth.schema.js';
import type { Caller } from './caller.js';
import { isErasedIn, nameOrErased } from './erased.js';
import { HoaScope } from './hoa-scope.js';
import { ERASED_EMAIL_ENDING } from './leaving.service.js';

/** One line of an audit trail: who did what to whom, and when. */
export interface AuditEntryView {
  readonly id: number;
  readonly at: Date;
  /** One of `AUDIT_ACTIONS`, or an action another module records. */
  readonly action: string;
  /** Who did it. Empty when nobody who was signed in caused it, such as a lockout. */
  readonly actorName: string | null;
  /** True when a Product Owner did it, who is not in the HOA. */
  readonly actorIsSupport: boolean;
  /** The person it was done to. `Former resident` once their details are erased. */
  readonly personName: string | null;
  readonly personErased: boolean;
  /** The lot it was about, or that person's newest lot in the HOA. Guards and admins have none. */
  readonly lotName: string | null;
  /** Where an invite went. Empty once that person's details are erased. */
  readonly invitedEmail: string | null;
  /** The role an invite gave or a removal took away. */
  readonly role: MembershipRole | null;
  /** What a resident was changed to. */
  readonly residency: Residency | null;
  /** Amounts, dates and what else the action records. Never a name, an email or a phone. */
  readonly details: Readonly<Record<string, unknown>>;
}

const actors = alias(accounts, 'actors');
const people = alias(accounts, 'people');
const aboutLot = alias(lots, 'about_lot');

/** Reads the audit trail (membership spec, "Account audit trail"). Nothing here or anywhere else changes an entry. */
@Injectable()
export class AuditTrailService {
  constructor(private readonly scope: HoaScope) {}

  /** The trail of the caller's own HOA or estate, newest first. */
  list(caller: Caller, { page, pageSize }: PageInput): Promise<Page<AuditEntryView>> {
    return this.scope.runForOwner(caller, async (data) => {
      const homes = data.tx
        .selectDistinctOn([memberships.accountId], {
          accountId: memberships.accountId,
          lotName: lots.name,
        })
        .from(memberships)
        .innerJoin(lots, eq(lots.id, memberships.lotId))
        .where(data.owns(memberships, isNotNull(memberships.lotId)))
        .orderBy(memberships.accountId, desc(memberships.id))
        .as('homes');
      const items = await data.tx
        .select({
          id: auditEntries.id,
          at: auditEntries.createdAt,
          action: auditEntries.action,
          actorName: nameOrErased(actors, auditEntries.hoaId, auditEntries.createdAt),
          actorIsSupport: sql<boolean>`coalesce(${actors.isProductOwner}, false)`,
          personName: nameOrErased(people, auditEntries.hoaId, auditEntries.createdAt),
          personErased: isErasedIn(people, auditEntries.hoaId, auditEntries.createdAt),
          lotName: sql<string | null>`coalesce(${aboutLot.name}, ${homes.lotName})`,
          invitedEmail: sql<
            string | null
          >`CASE WHEN ${invites.email} NOT LIKE ${`%${ERASED_EMAIL_ENDING}`} THEN ${invites.email} END`,
          role: sql<MembershipRole | null>`${auditEntries.details} ->> 'role'`,
          residency: sql<Residency | null>`CASE WHEN ${auditEntries.action} = ${AUDIT_ACTIONS.residencyChanged} THEN ${auditEntries.details} ->> 'to' END`,
          details: sql<Record<string, unknown>>`${auditEntries.details}`,
        })
        .from(auditEntries)
        .leftJoin(actors, eq(actors.id, auditEntries.actorAccountId))
        .leftJoin(
          people,
          and(eq(auditEntries.targetType, 'account'), eq(people.id, auditEntries.targetId)),
        )
        .leftJoin(
          aboutLot,
          and(
            eq(auditEntries.targetType, 'lot'),
            eq(aboutLot.id, auditEntries.targetId),
            eq(aboutLot.hoaId, auditEntries.hoaId),
          ),
        )
        .leftJoin(homes, eq(homes.accountId, people.id))
        .leftJoin(
          invites,
          and(
            eq(auditEntries.targetType, 'invite'),
            data.owns(invites, eq(invites.id, auditEntries.targetId)),
          ),
        )
        .where(data.owns(auditEntries))
        .orderBy(desc(auditEntries.createdAt), desc(auditEntries.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return { items, total: await data.tx.$count(auditEntries, data.owns(auditEntries)) };
    });
  }
}
