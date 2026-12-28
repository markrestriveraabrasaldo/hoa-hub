import { Injectable } from '@nestjs/common';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { AuditAction } from './audit.js';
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
import { HoaScope } from './hoa-scope.js';
import { ERASED_EMAIL_ENDING } from './leaving.service.js';

/** One line of an HOA's audit trail: who did what to whom, and when. */
export interface AuditEntryView {
  readonly id: number;
  readonly at: Date;
  readonly action: AuditAction;
  /** Who did it. Empty when nobody who was signed in caused it, such as a lockout. */
  readonly actorName: string | null;
  /** True when a Product Owner did it, who is not in the HOA. */
  readonly actorIsSupport: boolean;
  /** The person it was done to. `Former resident` once their details are erased. */
  readonly personName: string | null;
  readonly personErased: boolean;
  /** That person's newest lot in the HOA. Guards and admins have none. */
  readonly lotName: string | null;
  /** Where an invite went. Empty once that person's details are erased. */
  readonly invitedEmail: string | null;
  /** The role an invite gave or a removal took away. */
  readonly role: MembershipRole | null;
  /** What a resident was changed to. */
  readonly residency: Residency | null;
}

const actors = alias(accounts, 'actors');
const people = alias(accounts, 'people');

/** Reads the audit trail (membership spec, "Account audit trail"). Nothing here or anywhere else changes an entry. */
@Injectable()
export class AuditTrailService {
  constructor(private readonly scope: HoaScope) {}

  /** The caller's own HOA's trail, newest first. */
  list(caller: Caller, { page, pageSize }: PageInput): Promise<Page<AuditEntryView>> {
    return this.scope.runFor(caller, async (data) => {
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
          action: sql<AuditAction>`${auditEntries.action}`,
          actorName: actors.name,
          actorIsSupport: sql<boolean>`coalesce(${actors.isProductOwner}, false)`,
          personName: people.name,
          personErased: sql<boolean>`${people.erasedAt} IS NOT NULL`,
          lotName: homes.lotName,
          invitedEmail: sql<
            string | null
          >`CASE WHEN ${invites.email} NOT LIKE ${`%${ERASED_EMAIL_ENDING}`} THEN ${invites.email} END`,
          role: sql<MembershipRole | null>`${auditEntries.details} ->> 'role'`,
          residency: sql<Residency | null>`${auditEntries.details} ->> 'to'`,
        })
        .from(auditEntries)
        .leftJoin(actors, eq(actors.id, auditEntries.actorAccountId))
        .leftJoin(
          people,
          and(eq(auditEntries.targetType, 'account'), eq(people.id, auditEntries.targetId)),
        )
        .leftJoin(homes, eq(homes.accountId, people.id))
        .leftJoin(
          invites,
          and(
            eq(auditEntries.targetType, 'invite'),
            eq(invites.id, auditEntries.targetId),
            eq(invites.hoaId, auditEntries.hoaId),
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
