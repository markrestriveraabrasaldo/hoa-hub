import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { accounts, type MembershipRole, memberships } from './auth.schema.js';
import { HoaScope } from './hoa-scope.js';

/** The caller's place in their HOA. Only an active membership counts. */
export interface CallerMembership {
  readonly id: number;
  readonly hoaId: number;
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
  /** Locked out after too many wrong passwords. A locked account is refused everything. */
  readonly locked: boolean;
  /** Missing for Product Owners, and while a membership is pending, rejected, removed or expired. */
  readonly membership: CallerMembership | undefined;
}

@Injectable()
export class CallerService {
  constructor(private readonly scope: HoaScope) {}

  /**
   * Looks up the account and its active membership, once per request (design
   * Decision 2). This is one of the few lookups that is not about one HOA: it
   * is how the server learns which HOA the caller belongs to.
   */
  resolve(accountId: number): Promise<Caller | undefined> {
    return this.scope.runAcrossHoas(async (tx) => {
      const [row] = await tx
        .select({
          isProductOwner: accounts.isProductOwner,
          locked: sql<boolean>`coalesce(${accounts.lockedUntil} > now(), false)`,
          membershipId: memberships.id,
          hoaId: memberships.hoaId,
          role: memberships.role,
          lotId: memberships.lotId,
        })
        .from(accounts)
        .leftJoin(
          memberships,
          and(eq(memberships.accountId, accounts.id), eq(memberships.status, 'active')),
        )
        .where(eq(accounts.id, accountId))
        .limit(1);
      if (row === undefined) {
        return undefined;
      }

      const membership =
        row.membershipId === null || row.hoaId === null || row.role === null
          ? undefined
          : { id: row.membershipId, hoaId: row.hoaId, role: row.role, lotId: row.lotId };
      return { accountId, isProductOwner: row.isProductOwner, locked: row.locked, membership };
    });
  }
}
