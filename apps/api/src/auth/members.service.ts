import { Injectable } from '@nestjs/common';
import { asc, eq, sql } from 'drizzle-orm';
import { NotFoundError } from '../errors/app-errors.js';
import { AUDIT_ACTIONS } from './audit.js';
import type { Page, PageInput } from './auth-input.js';
import { accounts, auditEntries, lots, memberships, type Residency } from './auth.schema.js';
import type { Caller } from './caller.js';
import { type HoaData, HoaScope } from './hoa-scope.js';

/** An approved resident, as an HOA Admin sees them in the list. */
export interface MemberView {
  readonly id: number;
  readonly name: string;
  readonly lotName: string;
  readonly residency: Residency;
}

/** The approved residents of an HOA (membership spec, "Several members per lot"). */
@Injectable()
export class MembersService {
  constructor(private readonly scope: HoaScope) {}

  /** The caller's HOA's residents, lot by lot. */
  list(caller: Caller, { page, pageSize }: PageInput): Promise<Page<MemberView>> {
    return this.scope.runFor(caller, async (data) => {
      const items = await data.tx
        .select({
          id: memberships.id,
          name: accounts.name,
          lotName: lots.name,
          // The database makes sure a member has both a lot and this.
          residency: sql<Residency>`${memberships.residency}`,
        })
        .from(memberships)
        .innerJoin(accounts, eq(accounts.id, memberships.accountId))
        .innerJoin(lots, eq(lots.id, memberships.lotId))
        .where(approvedMembers(data))
        .orderBy(sql`${lots.name} COLLATE natural_order`, asc(accounts.name), asc(memberships.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return { items, total: await data.tx.$count(memberships, approvedMembers(data)) };
    });
  }

  /** Marks a resident as owner or tenant. Marking them as what they already are changes nothing. */
  changeResidency(caller: Caller, memberId: number, residency: Residency): Promise<void> {
    return this.scope.runFor(caller, async (data) => {
      const [member] = await data.tx
        .select({ accountId: memberships.accountId, residency: memberships.residency })
        .from(memberships)
        .where(approvedMembers(data, memberId))
        .for('update');
      if (member === undefined) {
        throw new NotFoundError();
      }
      if (member.residency === residency) {
        return;
      }
      await data.tx
        .update(memberships)
        .set({ residency, updatedAt: sql`now()` })
        .where(data.owns(memberships, eq(memberships.id, memberId)));
      await data.tx.insert(auditEntries).values({
        hoaId: data.hoaId,
        actorAccountId: caller.accountId,
        action: AUDIT_ACTIONS.residencyChanged,
        targetType: 'account',
        targetId: member.accountId,
        details: { from: member.residency, to: residency },
      });
    });
  }
}

function approvedMembers(data: HoaData, id?: number) {
  return data.owns(
    memberships,
    eq(memberships.role, 'hoa_member'),
    eq(memberships.status, 'active'),
    id === undefined ? undefined : eq(memberships.id, id),
  );
}
