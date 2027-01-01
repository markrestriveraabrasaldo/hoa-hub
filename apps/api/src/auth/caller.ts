import { Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { accessHasEnded } from './access-ended.js';
import {
  accounts,
  ESTATE_ROLES,
  type EstateRole,
  estates,
  HOA_ROLES,
  type HoaRole,
  hoas,
  type MembershipRole,
  memberships,
  sessions,
} from './auth.schema.js';
import { featuresOn, type HoaFeature, savedFeatures } from './hoa-features.js';
import { HoaScope } from './hoa-scope.js';

/** The caller's place in the HOA that is open. Only an active membership counts. */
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
   * for one of its own. Nobody has both, and nobody in an estate has a second place.
   */
  readonly estateMembership: CallerEstateMembership | undefined;
  /**
   * How many HOAs the caller could have open (add-second-hoa). With more than
   * one, a request that changes something has to say which HOA its page shows.
   */
  readonly activePlaces: number;
  /** For `isAdminAnywhere` only. What the caller may do comes from the role of the open place. */
  readonly isAdminSomewhere: boolean;
}

/**
 * For the sign-in code and the 12 idle hours, and for nothing else: whether the
 * account is the one of an admin in any HOA or estate, or of a Product Owner
 * (add-second-hoa, Decision 6). Whichever HOA is open, a stolen password must
 * not be enough. What someone may do in the open HOA is the role of
 * `membership`, which `@Allow` checks.
 */
export function isAdminAnywhere({ isProductOwner, isAdminSomewhere }: Caller): boolean {
  return isProductOwner || isAdminSomewhere;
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
   * Looks up the account and its active places, once per request (add-auth
   * design, Decision 2), and takes the one that is open on this session. This
   * is one of the few lookups that is not about one HOA: it is how the server
   * learns which HOA the caller is working in.
   *
   * Nothing the client sends is used. A session whose place ended, or that
   * has none yet, gets the HOA that the person changed to last
   * (add-second-hoa, Decision 2).
   *
   * Nobody is found for a person whose last HOA removed them. Their sessions
   * are deleted with the removal, and this also refuses one that was being
   * made at that same moment.
   */
  resolve(accountId: number, sessionId: number): Promise<Caller | undefined> {
    return this.scope.runAcrossHoas(async (tx) => {
      const rows = await tx
        .select({
          isProductOwner: accounts.isProductOwner,
          openMembershipId: sessions.openMembershipId,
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
        .leftJoin(sessions, and(eq(sessions.id, sessionId), eq(sessions.accountId, accounts.id)))
        .leftJoin(
          memberships,
          and(eq(memberships.accountId, accounts.id), eq(memberships.status, 'active')),
        )
        .leftJoin(hoas, eq(hoas.id, memberships.hoaId))
        .leftJoin(estates, eq(estates.id, memberships.estateId))
        .where(eq(accounts.id, accountId))
        .orderBy(sql`${memberships.lastOpenedAt} DESC NULLS LAST`, asc(memberships.id));
      const [lastUsed] = rows;
      if (lastUsed === undefined) {
        return undefined;
      }
      const open =
        rows.find(
          (row) => row.membershipId !== null && row.membershipId === row.openMembershipId,
        ) ?? lastUsed;
      const { isProductOwner, membershipId } = open;
      const place = placeOf(open);
      if (membershipId === null) {
        return !isProductOwner && (await accessHasEnded(tx, accountId))
          ? undefined
          : { accountId, isProductOwner, ...place, activePlaces: 0, isAdminSomewhere: false };
      }
      if (open.openMembershipId !== membershipId) {
        // From now on this device stays in this HOA, whatever another one changes to.
        await tx
          .update(sessions)
          .set({ openMembershipId: membershipId })
          .where(eq(sessions.id, sessionId));
      }
      return {
        accountId,
        isProductOwner,
        ...place,
        activePlaces: rows.length,
        isAdminSomewhere: rows.some(({ role }) => role === 'hoa_admin' || role === 'estate_admin'),
      };
    });
  }
}

/** The place of a row, as the one of the two kinds that it is. */
function placeOf(row: {
  readonly membershipId: number | null;
  readonly hoaId: number | null;
  readonly hoaName: string | null;
  readonly estateId: number | null;
  readonly estateName: string | null;
  readonly role: MembershipRole | null;
  readonly lotId: number | null;
  readonly features: Readonly<Record<string, boolean>>;
}): Pick<Caller, 'membership' | 'estateMembership'> {
  const { membershipId: id, hoaId, hoaName, estateId, estateName, lotId } = row;
  const hoaRole = HOA_ROLES.find((role) => role === row.role);
  const estateRole = ESTATE_ROLES.find((role) => role === row.role);
  return {
    membership:
      id === null || hoaId === null || hoaName === null || hoaRole === undefined
        ? undefined
        : { id, hoaId, hoaName, role: hoaRole, lotId, features: featuresOn(row.features) },
    estateMembership:
      id === null || estateId === null || estateName === null || estateRole === undefined
        ? undefined
        : { id, estateId, estateName, role: estateRole },
  };
}
