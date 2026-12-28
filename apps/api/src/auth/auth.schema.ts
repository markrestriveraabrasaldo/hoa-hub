import { type SQL, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  type PgColumn,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/**
 * The add-auth tables (design Decision 1). Columns hold only what the
 * proposal lists (DB-14). Later tasks add columns as they need them, each
 * through its own migration.
 */

const id = () => bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/**
 * Row security: the database's own copy of the rule that one HOA never sees
 * another (design Decision 2). A transaction sees a row of an HOA-owned table
 * only if it named that HOA (`app.hoa_id`) or said it works across all HOAs
 * (`app.all_hoas`). `HoaScope` in `hoa-scope.ts` is the only code that sets
 * either. With neither set, no row is visible and every write is refused.
 *
 * Every table with an `hoa_id` column needs this policy, and a migration that
 * forces row security on it. A test fails if a table has neither.
 */
function hoaRowSecurity(name: string, hoaIdColumn: PgColumn) {
  const inScope: SQL = sql`current_setting('app.all_hoas', true) = 'on' OR ${hoaIdColumn} = NULLIF(current_setting('app.hoa_id', true), '')::bigint`;
  return pgPolicy(name, {
    as: 'permissive',
    for: 'all',
    to: 'public',
    using: inScope,
    withCheck: inScope,
  });
}

export const MEMBERSHIP_ROLES = ['hoa_admin', 'hoa_member', 'security'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

export const MEMBERSHIP_STATUSES = ['pending', 'active', 'rejected', 'removed', 'expired'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const RESIDENCIES = ['owner', 'tenant'] as const;
export type Residency = (typeof RESIDENCIES)[number];

/** A homeowners association. Every other HOA-owned row points here. */
export const hoas = pgTable(
  'hoas',
  {
    id: id(),
    name: text().notNull(),
    // The random part of the HOA's join link (design Decision 7). Not a secret:
    // residents pass it on, and it only lets someone ask to join.
    joinCode: text()
      .notNull()
      .default(sql`replace(gen_random_uuid()::text, '-', '')`),
    createdAt: createdAt(),
  },
  (table) => [
    unique('hoas_join_code_unique').on(table.joinCode),
    check('hoas_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 100`),
    hoaRowSecurity('hoas_hoa_scope', table.id),
  ],
);

/** A lot in an HOA's lot list. Residents pick their lot from this list. */
export const lots = pgTable(
  'lots',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    name: text().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check('lots_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 100`),
    // Also serves as the index on hoa_id (DB-6).
    unique('lots_hoa_id_name_unique').on(table.hoaId, table.name),
    // Lets a membership prove its lot belongs to its own HOA.
    unique('lots_id_hoa_id_unique').on(table.id, table.hoaId),
    hoaRowSecurity('lots_hoa_scope', table.hoaId),
  ],
);

/**
 * One person, one row, one email. Product Owners are a flag here and have no
 * membership. The auth library calls this table "user".
 */
export const accounts = pgTable(
  'accounts',
  {
    id: id(),
    name: text().notNull(),
    email: text().notNull(),
    emailVerified: boolean().notNull().default(false),
    // The auth library requires this column. No proposal stores a picture, so it stays empty.
    image: text(),
    phone: text(),
    isProductOwner: boolean().notNull().default(false),
    // Wrong passwords in a row, and when a lockout ends (design Decision 4).
    failedSignInCount: integer().notNull().default(0),
    lockedUntil: timestamp({ withTimezone: true }),
    // When the person's name, email and phone were erased. The row then holds none of them.
    erasedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('accounts_email_unique').on(table.email),
    // Stored in lower case, so Ana@x and ana@x cannot be two accounts.
    check('accounts_email_lower_case', sql`${table.email} = lower(${table.email})`),
    check('accounts_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 100`),
    check('accounts_failed_sign_in_count_not_negative', sql`${table.failedSignInCount} >= 0`),
  ],
);

/**
 * How an account signs in: a password hash, or a link to a Google account.
 * The auth library calls this table "account".
 */
export const accountCredentials = pgTable(
  'account_credentials',
  {
    id: id(),
    // Not named `accountId` in code: the auth library uses that name for the
    // provider's id, and would look a person up by the wrong one of the two.
    ownerAccountId: bigint('account_id', { mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    // 'credential' for a password, or the name of the outside provider.
    providerId: text().notNull(),
    // The account's own id for a password, or the provider's id for the person.
    providerAccountId: text().notNull(),
    // An Argon2id hash. Never a readable password.
    passwordHash: text(),
    // The auth library requires the six columns below. No proposal needs the
    // outside provider's tokens, so they stay empty.
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('account_credentials_provider_unique').on(table.providerId, table.providerAccountId),
    index('account_credentials_account_id_index').on(table.ownerAccountId),
  ],
);

/** A signed-in device. Deleting the row signs that device out at once (Decision 6). */
export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    token: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    // The auth library requires these two columns. No proposal stores a
    // network address or a browser name, so they stay empty.
    ipAddress: text(),
    userAgent: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('sessions_token_unique').on(table.token),
    index('sessions_account_id_index').on(table.accountId),
  ],
);

/**
 * Single-use links sent by email, such as a password reset. Only a hash of
 * the token is stored (Decision 7). The auth library calls this table
 * "verification".
 */
export const linkTokens = pgTable(
  'link_tokens',
  {
    id: id(),
    // What the link is for, joined with a hash of its token.
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('link_tokens_identifier_index').on(table.identifier),
    // Finds the links sent to one account, to limit how often one is emailed.
    // A hash index, because the auth library also keeps long values here.
    index('link_tokens_value_index').using('hash', table.value),
  ],
);

/** Links an account to one HOA with a role, and for residents a lot. */
export const memberships = pgTable(
  'memberships',
  {
    id: id(),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    role: text({ enum: MEMBERSHIP_ROLES }).notNull(),
    status: text({ enum: MEMBERSHIP_STATUSES }).notNull(),
    lotId: bigint({ mode: 'number' }),
    residency: text({ enum: RESIDENCIES }),
    // When the HOA's admins were reminded that this request is still waiting.
    remindedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    // For a removed person this is when they were removed: nothing changes the row after that.
    updatedAt: updatedAt(),
  },
  (table) => [
    check('memberships_role_valid', sql`${table.role} IN ('hoa_admin', 'hoa_member', 'security')`),
    check(
      'memberships_status_valid',
      sql`${table.status} IN ('pending', 'active', 'rejected', 'removed', 'expired')`,
    ),
    check('memberships_residency_valid', sql`${table.residency} IN ('owner', 'tenant')`),
    // A resident always has a lot and is an owner or a tenant.
    check(
      'memberships_member_has_lot',
      sql`${table.role} <> 'hoa_member' OR (${table.lotId} IS NOT NULL AND ${table.residency} IS NOT NULL)`,
    ),
    // The lot must belong to the same HOA as the membership.
    foreignKey({
      name: 'memberships_lot_in_same_hoa',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }),
    // Design Decision 1: one membership per account. A rejected or
    // expired request does not count, because the person may ask to join again. A
    // removed one does not either.
    uniqueIndex('memberships_one_per_account')
      .on(table.accountId)
      .where(sql`${table.status} NOT IN ('removed', 'rejected', 'expired')`),
    index('memberships_hoa_id_status_index').on(table.hoaId, table.status),
    index('memberships_lot_id_index').on(table.lotId),
    hoaRowSecurity('memberships_hoa_scope', table.hoaId),
  ],
);

/**
 * One row for each sign-up of the last hour, to refuse more than 10 from one
 * network address (membership spec, "Too many sign-ups"). It holds a keyed
 * hash, never the address itself, and rows older than an hour are deleted.
 */
export const signUpAttempts = pgTable(
  'sign_up_attempts',
  {
    id: id(),
    networkHash: text().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('sign_up_attempts_network_hash_index').on(table.networkHash),
    index('sign_up_attempts_created_at_index').on(table.createdAt),
  ],
);

/** The roles an invite can give. Residents come through the join link instead. */
export const INVITE_ROLES = ['hoa_admin', 'security'] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

/**
 * An invitation by email to become an HOA Admin or a guard of one HOA. The
 * role is fixed here, never taken from the person who accepts (Decision 3).
 */
export const invites = pgTable(
  'invites',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    email: text().notNull(),
    role: text({ enum: INVITE_ROLES }).notNull(),
    // Only a hash of the link's token is stored (Decision 7).
    tokenHash: text().notNull(),
    invitedByAccountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    // Empty when the last email could not be sent.
    emailSentAt: timestamp({ withTimezone: true }),
    // Set when the link is used. It works once.
    acceptedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    check('invites_role_valid', sql`${table.role} IN ('hoa_admin', 'security')`),
    check('invites_email_lower_case', sql`${table.email} = lower(${table.email})`),
    unique('invites_token_hash_unique').on(table.tokenHash),
    // One open invite per email in an HOA. Inviting again replaces its link.
    uniqueIndex('invites_one_open_per_email')
      .on(table.hoaId, table.email)
      .where(sql`${table.acceptedAt} IS NULL`),
    index('invites_hoa_id_created_at_index').on(table.hoaId, table.createdAt),
    index('invites_invited_by_account_id_index').on(table.invitedByAccountId),
    hoaRowSecurity('invites_hoa_scope', table.hoaId),
  ],
);

/**
 * The audit trail: who did what to what, and when (Decision 10). Rows are
 * only ever inserted. They hold ids, never names or emails, so erasing a
 * person's details also clears them from the history shown.
 */
export const auditEntries = pgTable(
  'audit_entries',
  {
    id: id(),
    // Empty for events that belong to no HOA, such as a Product Owner's lockout.
    hoaId: bigint({ mode: 'number' }).references(() => hoas.id),
    // Empty when nobody signed in caused it, such as a lockout.
    actorAccountId: bigint({ mode: 'number' }).references(() => accounts.id),
    action: text().notNull(),
    targetType: text().notNull(),
    targetId: bigint({ mode: 'number' }),
    details: jsonb().notNull().default({}),
    createdAt: createdAt(),
  },
  (table) => [
    index('audit_entries_hoa_id_created_at_index').on(table.hoaId, table.createdAt),
    index('audit_entries_actor_account_id_index').on(table.actorAccountId),
    // An entry that belongs to no HOA is visible only to work across all HOAs.
    hoaRowSecurity('audit_entries_hoa_scope', table.hoaId),
  ],
);
