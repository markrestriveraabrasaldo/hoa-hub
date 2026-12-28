import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { accessHasEnded } from './access-ended.js';
import { accounts, hoas, type MembershipRole, memberships } from './auth.schema.js';
import { HoaScope } from './hoa-scope.js';

/** The caller's place in their HOA. Only an active membership counts. */
export interface CallerMembership {
  readonly id: number;
  readonly hoaId: number;
  readonly hoaName: string;
  readonly role: MembershipRole;
  /** The resident's lot. Admins and guards have none. */
  readonly lotId: number | null;
}

/**
 * Who is making this request, as the server knows them (API-9). Built from
 * the session and the database on every request, never from anything the
 * client sends.
 */
export interface Caller {
  readonly accountId: number;
  readonly isProductOwner: boolean;
  /** Missing for Product Owners, and while a request to join is pending, rejected or expired. */
  readonly membership: CallerMembership | undefined;
}

@Injectable()
export class CallerService {
  constructor(private readonly scope: HoaScope) {}

  /**
   * Looks up the account and its active membership, once per request (design
   * Decision 2). This is one of the few lookups that is not about one HOA: it
   * is how the server learns which HOA the caller belongs to.
   *
   * Nobody is found for a person whose HOA removed them. Their sessions are
   * deleted with the removal, and this also refuses one that was being made at
   * that same moment.
   */
  resolve(accountId: number): Promise<Caller | undefined> {
    return this.scope.runAcrossHoas(async (tx) => {
      const [row] = await tx
        .select({
          isProductOwner: accounts.isProductOwner,
          membershipId: memberships.id,
          hoaId: memberships.hoaId,
          hoaName: hoas.name,
          role: memberships.role,
          lotId: memberships.lotId,
        })
        .from(accounts)
        .leftJoin(
          memberships,
          and(eq(memberships.accountId, accounts.id), eq(memberships.status, 'active')),
        )
        .leftJoin(hoas, eq(hoas.id, memberships.hoaId))
        .where(eq(accounts.id, accountId))
        .limit(1);
      if (row === undefined) {
        return undefined;
      }

      const membership =
        row.membershipId === null || row.hoaId === null || row.hoaName === null || row.role === null
          ? undefined
          : {
              id: row.membershipId,
              hoaId: row.hoaId,
              hoaName: row.hoaName,
              role: row.role,
              lotId: row.lotId,
            };
      if (
        membership === undefined &&
        !row.isProductOwner &&
        (await accessHasEnded(tx, accountId))
      ) {
        return undefined;
      }
      return { accountId, isProductOwner: row.isProductOwner, membership };
    });
  }
}
