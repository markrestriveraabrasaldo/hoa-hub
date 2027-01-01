import { type AnyColumn, type SQL, sql } from 'drizzle-orm';
import { memberships } from './auth.schema.js';

/** What history shows in place of the name of a person whose details were erased. */
export const ERASED_NAME = 'Former resident';

/** `accounts`, or an alias of it. */
interface Person {
  readonly id: AnyColumn;
  readonly name: AnyColumn;
  readonly erasedAt: AnyColumn;
}

/**
 * Whether the person of a record is erased for the HOA of that record
 * (add-second-hoa, Decision 10). Their account is erased, or this HOA erased
 * them while the account lives on in another one. A record from after they came
 * back to the HOA is about their new place, and shows them again.
 *
 * Every view of an HOA that shows a name asks here. `person` is the joined
 * `accounts`, or an alias of it, and `madeAt` is when the record was made.
 */
export function isErasedIn(
  person: Person,
  hoaId: AnyColumn | number,
  madeAt: AnyColumn | SQL,
): SQL<boolean> {
  return sql<boolean>`(${person.erasedAt} IS NOT NULL OR (
    EXISTS (
      SELECT 1 FROM ${memberships} AS gone
      WHERE gone.account_id = ${person.id} AND gone.hoa_id = ${hoaId} AND gone.erased_at IS NOT NULL
    ) AND NOT EXISTS (
      SELECT 1 FROM ${memberships} AS back
      WHERE back.account_id = ${person.id} AND back.hoa_id = ${hoaId}
        AND back.erased_at IS NULL AND back.created_at <= ${madeAt}
    )
  ))`;
}

/** The name of the person of a record, or nothing once this HOA erased their details. */
export function nameUnlessErased(
  person: Person,
  hoaId: AnyColumn | number,
  madeAt: AnyColumn | SQL,
): SQL<string | null> {
  return sql<
    string | null
  >`CASE WHEN ${isErasedIn(person, hoaId, madeAt)} THEN NULL ELSE ${person.name} END`;
}

/**
 * The same, with the words that stand in for an erased name. An erased account
 * holds them already, and they may be others for the people of an estate.
 */
export function nameOrErased(
  person: Person,
  hoaId: AnyColumn | number,
  madeAt: AnyColumn | SQL,
): SQL<string | null> {
  return sql<string | null>`CASE
    WHEN ${person.erasedAt} IS NULL AND ${isErasedIn(person, hoaId, madeAt)} THEN ${ERASED_NAME}
    ELSE ${person.name} END`;
}
