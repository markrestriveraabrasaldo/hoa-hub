import { and, asc, eq, inArray, type SQL } from 'drizzle-orm';
import {
  AlreadyInHoaError,
  NeedsOwnEmailError,
  OnePlaceOnlyError,
  TooManyHoasError,
} from './auth-errors.js';
import { accounts, type MembershipRole, memberships, type Residency } from './auth.schema.js';
import type { Owner, Transaction } from './hoa-scope.js';

/** How many HOAs one account can be in, counting requests that wait (second-hoa spec, "Sixth HOA"). */
export const HOAS_PER_ACCOUNT = 5;

/** The place to make. Only a resident has a lot, and only a resident has to wait for an admin. */
export type NewPlace = { readonly accountId: number } & Owner &
  (
    | {
        readonly role: 'hoa_member';
        readonly status: 'pending';
        readonly lotId: number;
        readonly residency: Residency;
      }
    | { readonly role: Exclude<MembershipRole, 'hoa_member'>; readonly status: 'active' }
  );

/** An account that is locked until the transaction ends, and its places that count. */
export interface LockedAccount {
  readonly isProductOwner: boolean;
  /** Active ones and requests that wait, the oldest first. */
  readonly places: readonly {
    readonly id: number;
    readonly hoaId: number | null;
    readonly estateId: number | null;
    readonly role: MembershipRole;
    readonly status: 'active' | 'pending';
  }[];
}

/**
 * Whatever gives or takes a place of an account waits for its turn here, so
 * two of them at the same moment each see what the other did.
 *
 * `tx` must be a transaction across all HOAs.
 */
export async function lockAccount(tx: Transaction, accountId: number): Promise<LockedAccount> {
  const [account] = await tx
    .select({ isProductOwner: accounts.isProductOwner })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .for('update');
  if (account === undefined) {
    throw new Error('A place needs an account that exists.');
  }
  const found = await tx
    .select({
      id: memberships.id,
      hoaId: memberships.hoaId,
      estateId: memberships.estateId,
      role: memberships.role,
      status: memberships.status,
    })
    .from(memberships)
    .where(placesThatCount(accountId))
    .orderBy(asc(memberships.id));
  return {
    isProductOwner: account.isProductOwner,
    places: found.flatMap(({ status, ...place }) =>
      status === 'active' || status === 'pending' ? [{ ...place, status }] : [],
    ),
  };
}

/**
 * The only way to a place in an HOA or an estate (add-second-hoa, Decision 1):
 * signing up, asking to join and accepting an invite all end here. It checks
 * what the indexes cannot, for an account that it locks first:
 *
 * - a Product Owner has no place;
 * - a guard and the people of an estate have no second one;
 * - nobody has more than 5, or two in one HOA.
 *
 * Gives the id of the new membership.
 */
export async function addPlace(tx: Transaction, place: NewPlace): Promise<number> {
  const { isProductOwner, places } = await lockAccount(tx, place.accountId);
  if (places.some((one) => one.hoaId === place.hoaId && one.estateId === place.estateId)) {
    throw new AlreadyInHoaError();
  }
  if (isProductOwner || places.some(standsAlone)) {
    throw new OnePlaceOnlyError();
  }
  if (standsAlone(place) && places.length > 0) {
    throw new NeedsOwnEmailError();
  }
  if (places.length >= HOAS_PER_ACCOUNT) {
    throw new TooManyHoasError();
  }
  const [added] = await tx.insert(memberships).values(place).returning({ id: memberships.id });
  if (added === undefined) {
    throw new Error('The place was not saved.');
  }
  return added.id;
}

/** A guard, and whoever works for an estate, has this one place and no other. */
export function standsAlone({
  role,
  estateId,
}: {
  readonly role: MembershipRole;
  readonly estateId: number | null;
}): boolean {
  return role === 'security' || estateId !== null;
}

function placesThatCount(accountId: number): SQL | undefined {
  return and(
    eq(memberships.accountId, accountId),
    inArray(memberships.status, ['active', 'pending']),
  );
}
