import { Injectable } from '@nestjs/common';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { NotFoundError } from '../errors/app-errors.js';
import { AUDIT_ACTIONS } from './audit.js';
import type { Page, PageInput } from './auth-input.js';
import { accounts, auditEntries, hoas, lots, memberships } from './auth.schema.js';
import type { Caller } from './caller.js';
import { HoaScope } from './hoa-scope.js';
import { peopleOf, type PersonView, selectPeople } from './people.js';

/** Someone in the support list. Their email and phone take another, recorded, step. */
export type PersonInSupportList = Omit<PersonView, 'email' | 'phone'>;

/**
 * The only way a Product Owner sees who is in an HOA (membership spec, "Who
 * can see personal details"). It is read-only, and every look is written to
 * that HOA's audit trail in the same transaction that reads, so nothing is
 * shown that was not recorded.
 */
@Injectable()
export class SupportService {
  constructor(private readonly scope: HoaScope) {}

  /** Its HOA Admins, everyone else lot by lot, then everyone it removed. */
  list(
    caller: Caller,
    hoaId: number,
    { page, pageSize }: PageInput,
  ): Promise<Page<PersonInSupportList>> {
    return this.scope.run(hoaId, async (data) => {
      if ((await data.tx.$count(hoas, eq(hoas.id, hoaId))) === 0) {
        throw new NotFoundError();
      }
      await data.tx.insert(auditEntries).values({
        hoaId,
        actorAccountId: caller.accountId,
        action: AUDIT_ACTIONS.supportMembersViewed,
        targetType: 'hoa',
        targetId: hoaId,
        details: { page },
      });
      const people = await selectPeople(data)
        .orderBy(
          asc(memberships.status),
          desc(eq(memberships.role, 'hoa_admin')),
          sql`${lots.name} COLLATE natural_order NULLS FIRST`,
          asc(accounts.name),
          asc(memberships.id),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: people.map(({ email: _email, phone: _phone, ...rest }) => rest),
        total: await data.tx.$count(memberships, peopleOf(data)),
      };
    });
  }

  /** One person's details. */
  open(caller: Caller, hoaId: number, memberId: number): Promise<PersonView> {
    return this.scope.run(hoaId, async (data) => {
      const [person] = await selectPeople(data, eq(memberships.id, memberId));
      const membership = await data.find(memberships, memberId);
      if (person === undefined || membership === undefined) {
        throw new NotFoundError();
      }
      await data.tx.insert(auditEntries).values({
        hoaId,
        actorAccountId: caller.accountId,
        action: AUDIT_ACTIONS.supportMemberViewed,
        targetType: 'account',
        targetId: membership.accountId,
      });
      return person;
    });
  }
}
