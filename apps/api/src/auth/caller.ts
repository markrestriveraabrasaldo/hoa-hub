import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { accessHasEnded } from './access-ended.js';
import {
  accounts,
  ESTATE_ROLES,
  type EstateRole,
  estates,
  HOA_ROLES,
  type HoaRole,
  hoas,
  memberships,
} from './auth.schema.js';
import { featuresOn, type HoaFeature, savedFeatures } from './hoa-features.js';
import { HoaScope } from './hoa-scope.js';

/** The caller's place in their HOA. Only an active membership counts. */
export interface CallerMembership {
  readonly id: number;
  readonly hoaId: number;
  readonly hoaName: string;
  readonly role: HoaRole;
  /** The resident's lot. Admins and guards have none. */
  readonly lotId: number | null;
  /** What the HOA can use (add-hoa-features). */
  readonly features: readonly HoaFeature[];
}

/** The caller's place in an estate, for its admins and guards (add-gate-pass, Decision 3). */
export interface CallerEstateMembership {
  readonly id: number;
  readonly estateId: number;
  readonly estateName: string;
  readonly role: EstateRole;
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
  /**
   * Apart from `membership`, so work for an HOA never takes an estate's guard
   * for one of its own. Nobody has both.
   */
  readonly estateMembership: CallerEstateMembership | undefined;
}

/** An HOA Admin, an Estate Admin or a Product Owner: the people who can open what belongs to others. */
export function isAdmin({ isProductOwner, membership, estateMembership }: Caller): boolean {
  return (
    isProductOwner || membership?.role === 'hoa_admin' || estateMembership?.role === 'estate_admin'
  );
}

/** The id of the caller's place, in whichever of the two it is. */
export function placeIdOf({ membership, estateMembership }: Caller): number | undefined {
  return membership?.id ?? estateMembership?.id;
}

/** An HOA without gate passes has no work for guards, and is not told of them (add-hoa-features). */
export function hasGuards({ membership }: Caller): boolean {
  return membership?.features.includes('gate_passes') ?? true;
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
          estateId: memberships.estateId,
          estateName: estates.name,
          role: memberships.role,
          lotId: memberships.lotId,
          features: savedFeatures(memberships.hoaId),
        })
        .from(accounts)
        .leftJoin(
          memberships,
          and(eq(memberships.accountId, accounts.id), eq(memberships.status, 'active')),
        )
        .leftJoin(hoas, eq(hoas.id, memberships.hoaId))
        .leftJoin(estates, eq(estates.id, memberships.estateId))
        .where(eq(accounts.id, accountId))
        .limit(1);
      if (row === undefined) {
        return undefined;
      }

      const { membershipId, hoaId, hoaName, estateId, estateName, lotId } = row;
      const hoaRole = HOA_ROLES.find((role) => role === row.role);
      const estateRole = ESTATE_ROLES.find((role) => role === row.role);
      const membership =
        membershipId === null || hoaId === null || hoaName === null || hoaRole === undefined
          ? undefined
          : {
              id: membershipId,
              hoaId,
              hoaName,
              role: hoaRole,
              lotId,
              features: featuresOn(row.features),
            };
      const estateMembership =
        membershipId === null ||
        estateId === null ||
        estateName === null ||
        estateRole === undefined
          ? undefined
          : { id: membershipId, estateId, estateName, role: estateRole };
      if (
        membership === undefined &&
        estateMembership === undefined &&
        !row.isProductOwner &&
        (await accessHasEnded(tx, accountId))
      ) {
        return undefined;
      }
      return { accountId, isProductOwner: row.isProductOwner, membership, estateMembership };
    });
  }
}
