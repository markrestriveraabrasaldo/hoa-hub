import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, ne, type SQL, sql } from 'drizzle-orm';
import { NotFoundError } from '../errors/app-errors.js';
import { type Named, placesForLots } from './areas.service.js';
import { AUDIT_ACTIONS } from './audit.js';
import type { Page } from './auth-input.js';
import { accounts, auditEntries, lots, memberships, type Residency } from './auth.schema.js';
import { type Caller, type CallerMembership, hasGuards, placeIdOf } from './caller.js';
import { HoaData, HoaScope, type OwnerData } from './hoa-scope.js';
import { byPlace, type LotSearch } from './lots.service.js';
import { countPeople, personMatches, type PersonView, selectPeople } from './people.js';

/** The lists an HOA Admin can open. */
export const MEMBER_GROUPS = ['residents', 'guards_and_admins', 'removed'] as const;
export type MemberGroup = (typeof MEMBER_GROUPS)[number];

/** All that a guard may know about a resident. */
export interface NameAndLot {
  readonly name: string;
  readonly lotName: string | null;
}

export interface MemberInList extends PersonView {
  /** True for the admin who is looking. */
  readonly isYou: boolean;
  /** The village or phase of their lot. Empty for a lot that still needs one, and without a lot. */
  readonly area: Named | null;
}

const IS_ACTIVE = eq(memberships.status, 'active');
const IS_RESIDENT = eq(memberships.role, 'hoa_member');

const GROUPS: Readonly<
  Record<
    MemberGroup,
    {
      readonly where: readonly SQL[];
      /** What comes before the village or phase in the order. */
      readonly first?: SQL;
      readonly order: readonly SQL[];
    }
  >
> = {
  residents: {
    where: [IS_ACTIVE, IS_RESIDENT],
    order: [sql`${lots.name} COLLATE natural_order`, asc(accounts.name)],
  },
  guards_and_admins: {
    where: [IS_ACTIVE, ne(memberships.role, 'hoa_member')],
    order: [asc(memberships.role), asc(accounts.name)],
  },
  removed: {
    where: [eq(memberships.status, 'removed')],
    // Residents, and then those who had no lot.
    first: sql`${memberships.role} <> 'hoa_member'`,
    order: [desc(memberships.updatedAt)],
  },
};

/** The people of an HOA, and who may see what about them (membership spec, "Who can see personal details"). */
@Injectable()
export class MembersService {
  constructor(private readonly scope: HoaScope) {}

  /** One group of people in the caller's HOA or estate whose name or lot holds the search text, for its admins. */
  list(
    caller: Caller,
    group: MemberGroup,
    { search, page, pageSize }: LotSearch,
  ): Promise<Page<MemberInList>> {
    const { where: inGroup, first, order } = GROUPS[group];
    const where = [
      ...inGroup,
      group === 'guards_and_admins' && !hasGuards(caller)
        ? ne(memberships.role, 'security')
        : undefined,
      personMatches(search),
    ];
    return this.scope.runForOwner(caller, async (data) => {
      // An estate has no lots.
      const places = data instanceof HoaData ? await placesForLots(data) : [];
      const people = await selectPeople(data, ...where)
        .orderBy(
          ...(first === undefined ? [] : [first]),
          ...byPlace(places),
          ...order,
          asc(memberships.id),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      const areaIds = await areaIdsOf(data, people);
      return {
        items: people.map((person) => ({
          ...person,
          isYou: person.id === placeIdOf(caller),
          area: places.find(({ id }) => id === areaIds.get(person.id)) ?? null,
        })),
        total: await countPeople(data, ...where),
      };
    });
  }

  /** The caller's own details. */
  own(caller: Caller): Promise<PersonView> {
    return this.scope.runForOwner(caller, async (data) => {
      const [person] = await selectPeople(data, isCaller(caller));
      if (person === undefined) {
        throw new NotFoundError();
      }
      return person;
    });
  }

  /**
   * One person, as much of them as the caller's role may see: everything for
   * an HOA Admin, a resident's name and lot for a guard, and only themselves
   * for a member. Anyone else does not exist, as far as the answer shows.
   */
  find(caller: Caller, memberId: number): Promise<PersonView | NameAndLot> {
    return this.scope.runFor(caller, async (data) => {
      const { role } = membershipOf(caller);
      const isAsked = eq(memberships.id, memberId);
      if (role === 'security') {
        const [resident] = await selectPeople(data, isAsked, IS_ACTIVE, IS_RESIDENT);
        if (resident === undefined) {
          throw new NotFoundError();
        }
        return { name: resident.name, lotName: resident.lotName };
      }
      const [person] = await selectPeople(
        data,
        isAsked,
        role === 'hoa_admin' ? undefined : isCaller(caller),
      );
      if (person === undefined) {
        throw new NotFoundError();
      }
      return person;
    });
  }

  /** Marks a resident as owner or tenant. Marking them as what they already are changes nothing. */
  changeResidency(caller: Caller, memberId: number, residency: Residency): Promise<void> {
    return this.scope.runFor(caller, async (data) => {
      const [member] = await data.tx
        .select({ accountId: memberships.accountId, residency: memberships.residency })
        .from(memberships)
        .where(data.owns(memberships, eq(memberships.id, memberId), IS_ACTIVE, IS_RESIDENT))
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

/** The village or phase of each person's lot, by the id of the person. */
async function areaIdsOf(
  data: OwnerData,
  people: readonly PersonView[],
): Promise<ReadonlyMap<number, number | null>> {
  const shown = people.map(({ id }) => id);
  const found = await data.tx
    .select({ id: memberships.id, areaId: lots.areaId })
    .from(memberships)
    .innerJoin(lots, and(eq(lots.id, memberships.lotId), eq(lots.hoaId, memberships.hoaId)))
    .where(data.owns(memberships, inArray(memberships.id, shown)));
  return new Map(found.map(({ id, areaId }) => [id, areaId]));
}

function membershipOf(caller: Caller): CallerMembership {
  if (caller.membership === undefined) {
    throw new NotFoundError();
  }
  return caller.membership;
}

function isCaller(caller: Caller): SQL {
  return eq(memberships.id, placeIdOf(caller) ?? 0);
}
