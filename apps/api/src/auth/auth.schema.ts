import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { createdAt, hoaRowSecurity, id, ownerRowSecurity, updatedAt } from '../database/columns.js';

/**
 * The add-auth tables (design Decision 1). Columns hold only what the
 * proposal lists (DB-14). Later tasks add columns as they need them, each
 * through its own migration.
 */

export const HOA_ROLES = ['hoa_admin', 'hoa_member', 'security'] as const;
export type HoaRole = (typeof HOA_ROLES)[number];

/** An estate has admins and guards, and no residents (add-gate-pass, Decision 3). */
export const ESTATE_ROLES = ['estate_admin', 'security'] as const;
export type EstateRole = (typeof ESTATE_ROLES)[number];

export type MembershipRole = HoaRole | EstateRole;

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

const CLOCK_TIME = "'^([01][0-9]|2[0-3]):[0-5][0-9]$'";
/** `08:00`. Opening and closing go together, and opening comes first. No times means closed. */
const openHours = (name: string, opens: AnyPgColumn, closes: AnyPgColumn) =>
  check(
    `hoa_contacts_${name}_hours_valid`,
    sql`num_nulls(${opens}, ${closes}) = 2 OR (num_nulls(${opens}, ${closes}) = 0 AND ${opens} ~ ${sql.raw(CLOCK_TIME)} AND ${closes} ~ ${sql.raw(CLOCK_TIME)} AND ${opens} < ${closes})`,
  );

/** How residents reach their HOA, as an HOA Admin wrote it (add-hoa-contact-and-payment-news). An HOA without a row has not said. */
export const hoaContacts = pgTable(
  'hoa_contacts',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      // It goes with an HOA that was never used.
      .references(() => hoas.id, { onDelete: 'cascade' }),
    phone: text(),
    email: text(),
    place: text(),
    weekdaysOpen: text(),
    weekdaysClose: text(),
    saturdayOpen: text(),
    saturdayClose: text(),
    sundayOpen: text(),
    sundayClose: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('hoa_contacts_hoa_id_unique').on(table.hoaId),
    check('hoa_contacts_phone_length', sql`char_length(${table.phone}) BETWEEN 1 AND 20`),
    check('hoa_contacts_email_length', sql`char_length(${table.email}) BETWEEN 1 AND 254`),
    check('hoa_contacts_place_length', sql`char_length(${table.place}) BETWEEN 1 AND 200`),
    openHours('weekdays', table.weekdaysOpen, table.weekdaysClose),
    openHours('saturday', table.saturdayOpen, table.saturdayClose),
    openHours('sunday', table.sundayOpen, table.sundayClose),
    hoaRowSecurity('hoa_contacts_hoa_scope', table.hoaId),
  ],
);

/**
 * What a Product Owner turned on or off for an HOA (add-hoa-features). Without a
 * row, a feature is as it starts: see `HOA_FEATURES`.
 */
export const hoaFeatures = pgTable(
  'hoa_features',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      // It goes with an HOA that was never used.
      .references(() => hoas.id, { onDelete: 'cascade' }),
    // Not checked against a list, so that a new feature needs no migration.
    feature: text().notNull(),
    isOn: boolean().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('hoa_features_hoa_id_feature_unique').on(table.hoaId, table.feature),
    check('hoa_features_feature_length', sql`char_length(${table.feature}) BETWEEN 1 AND 50`),
    hoaRowSecurity('hoa_features_hoa_scope', table.hoaId),
  ],
);

/** A group of villages inside one perimeter, such as `Greenwoods Estate`. A village needs none (add-gate-pass, Decision 1). */
export const estates = pgTable(
  'estates',
  { id: id(), name: text().notNull(), createdAt: createdAt() },
  (table) => [
    unique('estates_name_unique').on(table.name),
    check('estates_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 100`),
  ],
);

export const AREA_KINDS = ['village', 'phase'] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

/** A village, or a phase of one. Set up by Product Owners. It says nothing about who lives there. */
export const areas = pgTable(
  'areas',
  {
    id: id(),
    kind: text({ enum: AREA_KINDS }).notNull(),
    name: text().notNull(),
    // The village of a phase. `areas.service.ts` checks that it is one.
    parentId: bigint({ mode: 'number' }).references((): AnyPgColumn => areas.id),
    // Villages only. A phase is in the estate of its village.
    estateId: bigint({ mode: 'number' }).references(() => estates.id),
    createdAt: createdAt(),
  },
  (table) => [
    check('areas_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 100`),
    check(
      'areas_kind_valid',
      sql`(${table.kind} = 'village' AND ${table.parentId} IS NULL) OR (${table.kind} = 'phase' AND ${table.parentId} IS NOT NULL AND ${table.estateId} IS NULL)`,
    ),
    // Both also serve as the index on the foreign key (DB-6). Villages with no
    // estate may share a name: they can be in different towns.
    unique('areas_parent_id_name_unique').on(table.parentId, table.name),
    unique('areas_estate_id_name_unique').on(table.estateId, table.name),
  ],
);

/** Which HOA owns which area. Owning a village means owning all its phases. */
export const hoaAreas = pgTable(
  'hoa_areas',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    areaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => areas.id),
    createdAt: createdAt(),
  },
  (table) => [
    unique('hoa_areas_area_id_unique').on(table.areaId),
    index('hoa_areas_hoa_id_index').on(table.hoaId),
    hoaRowSecurity('hoa_areas_hoa_scope', table.hoaId),
  ],
);

/**
 * The first number or letters after the word Block or Blk, in capitals, and
 * without zeros in front of a number. `Block Lot 5` names no block.
 */
const BLOCK_IN_NAME = String.raw`upper(regexp_replace(substring("name" from '(?i)\m(?:block|blk)(?:[\s.#:-]*(?=[0-9])|[\s.#:-]+(?!lot\M))([0-9a-z]+)\M'), '^0+(?=[0-9])', ''))`;

/** A lot in an HOA's lot list. Residents pick their lot from this list. */
export const lots = pgTable(
  'lots',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    name: text().notNull(),
    // The phase it is in, or the village when that has no phases. Empty while the HOA owns no area.
    areaId: bigint({ mode: 'number' }).references(() => areas.id),
    // Worked out by the database from the name, so it is right after every rename: `3` for
    // `Block 03, Lot 12`. Empty when the name has none (add-posts-for-phases-and-blocks, Decision 1).
    block: text().generatedAlwaysAs(sql.raw(BLOCK_IN_NAME)),
    createdAt: createdAt(),
  },
  (table) => [
    index('lots_hoa_id_area_id_block_index').on(table.hoaId, table.areaId, table.block),
    index('lots_area_id_index').on(table.areaId),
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
    // When another Product Owner removed this one. Empty for everybody else.
    productOwnerUntil: timestamp({ withTimezone: true }),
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
    // When the person typed their sign-in code. Only admins and Product Owners are asked for one.
    codePassedAt: timestamp({ withTimezone: true }),
    // The place whose HOA is open on this device (add-second-hoa, Decision 2). Only the server writes it.
    openMembershipId: bigint({ mode: 'number' }).references((): AnyPgColumn => memberships.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('sessions_token_unique').on(table.token),
    index('sessions_account_id_index').on(table.accountId),
    index('sessions_open_membership_id_index').on(table.openMembershipId),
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

/** Links an account to one HOA or one estate with a role, and for residents a lot. */
export const memberships = pgTable(
  'memberships',
  {
    id: id(),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    hoaId: bigint({ mode: 'number' }).references(() => hoas.id),
    estateId: bigint({ mode: 'number' }).references(() => estates.id),
    role: text({ enum: [...HOA_ROLES, 'estate_admin'] }).notNull(),
    status: text({ enum: MEMBERSHIP_STATUSES }).notNull(),
    lotId: bigint({ mode: 'number' }),
    residency: text({ enum: RESIDENCIES }),
    // When the HOA's admins were reminded that this request is still waiting.
    remindedAt: timestamp({ withTimezone: true }),
    // When an admin approved the request. Empty when the place did not begin with one.
    joinedAt: timestamp({ withTimezone: true }),
    // The person stopped the emails of Important announcements (add-announcements, Decision 13). Nobody else is shown this.
    announcementEmailsOff: boolean().notNull().default(false),
    // When the person last changed to this HOA. The newest opens at their next sign-in (add-second-hoa, Decision 2).
    lastOpenedAt: timestamp({ withTimezone: true }),
    // When this HOA erased the person's details (Decision 10). The account may still be in use in another HOA.
    erasedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    // For a removed person this is when they were removed: nothing changes the row after that.
    updatedAt: updatedAt(),
  },
  (table) => [
    // Exactly one owner, with a role that owner has. Nobody lives in an estate itself.
    check(
      'memberships_role_valid',
      sql`(${table.hoaId} IS NOT NULL AND ${table.estateId} IS NULL AND ${table.role} IN ('hoa_admin', 'hoa_member', 'security'))
        OR (${table.hoaId} IS NULL AND ${table.estateId} IS NOT NULL AND ${table.role} IN ('estate_admin', 'security') AND ${table.lotId} IS NULL)`,
    ),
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
    // One place for an account in each HOA (add-second-hoa, Decision 1). A rejected or
    // expired request does not count, because the person may ask to join again. A
    // removed one does not either. `addPlace` checks what an index cannot.
    uniqueIndex('memberships_one_per_account_and_hoa')
      .on(table.accountId, table.hoaId)
      .where(sql`${table.status} NOT IN ('removed', 'rejected', 'expired')`),
    // A guard and the people of an estate have one such place at most.
    uniqueIndex('memberships_one_for_guards_and_estates')
      .on(table.accountId)
      .where(
        sql`(${table.role} = 'security' OR ${table.estateId} IS NOT NULL) AND ${table.status} NOT IN ('removed', 'rejected', 'expired')`,
      ),
    // Every place an account has or had, such as to sign in.
    index('memberships_account_id_index').on(table.accountId),
    index('memberships_hoa_id_status_index').on(table.hoaId, table.status),
    index('memberships_estate_id_status_index').on(table.estateId, table.status),
    index('memberships_lot_id_index').on(table.lotId),
    ownerRowSecurity('memberships_hoa_scope', table.hoaId, table.estateId),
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
export const INVITE_ROLES = ['hoa_admin', 'estate_admin', 'security'] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

/** What someone can become through the link of an invite. Only another Product Owner invites a Product Owner (add-product-owners). */
export type InvitedRole = InviteRole | 'product_owner';

/**
 * An invitation by email to become an admin or a guard of one HOA or one estate, or a
 * Product Owner, who belongs to neither. The
 * role is fixed here, never taken from the person who accepts (Decision 3).
 */
export const invites = pgTable(
  'invites',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' }).references(() => hoas.id),
    estateId: bigint({ mode: 'number' }).references(() => estates.id),
    email: text().notNull(),
    role: text({ enum: [...INVITE_ROLES, 'product_owner'] }).notNull(),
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
    check(
      'invites_role_valid',
      sql`(${table.hoaId} IS NOT NULL AND ${table.estateId} IS NULL AND ${table.role} IN ('hoa_admin', 'security'))
        OR (${table.hoaId} IS NULL AND ${table.estateId} IS NOT NULL AND ${table.role} IN ('estate_admin', 'security'))
        OR (${table.hoaId} IS NULL AND ${table.estateId} IS NULL AND ${table.role} = 'product_owner')`,
    ),
    check('invites_email_lower_case', sql`${table.email} = lower(${table.email})`),
    unique('invites_token_hash_unique').on(table.tokenHash),
    // One open invite per email in an HOA or an estate. Inviting again replaces its link.
    uniqueIndex('invites_one_open_per_email')
      .on(table.hoaId, table.email)
      .where(sql`${table.acceptedAt} IS NULL`),
    uniqueIndex('invites_one_open_per_email_in_estate')
      .on(table.estateId, table.email)
      .where(sql`${table.acceptedAt} IS NULL`),
    uniqueIndex('invites_one_open_per_email_of_product_owners')
      .on(table.email)
      .where(sql`${table.acceptedAt} IS NULL AND ${table.role} = 'product_owner'`),
    index('invites_hoa_id_created_at_index').on(table.hoaId, table.createdAt),
    index('invites_invited_by_account_id_index').on(table.invitedByAccountId),
    ownerRowSecurity('invites_hoa_scope', table.hoaId, table.estateId),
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
    // Both are empty for events that belong to nobody, such as a Product Owner's lockout.
    // No foreign keys: an entry can never be removed, and it outlives an unused
    // HOA or estate that a Product Owner deletes.
    hoaId: bigint({ mode: 'number' }),
    estateId: bigint({ mode: 'number' }),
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
    index('audit_entries_estate_id_created_at_index').on(table.estateId, table.createdAt),
    check('audit_entries_one_owner', sql`num_nonnulls(${table.hoaId}, ${table.estateId}) <= 1`),
    index('audit_entries_actor_account_id_index').on(table.actorAccountId),
    // An entry that belongs to nobody is visible only to work across all HOAs.
    ownerRowSecurity('audit_entries_hoa_scope', table.hoaId, table.estateId),
  ],
);

/**
 * The code from an authenticator app that admins and Product Owners type after
 * they sign in (add-admin-sign-in-code). One row for each account that has set
 * it up, or has started to.
 */
export const signInCodes = pgTable(
  'sign_in_codes',
  {
    id: id(),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    // Encrypted, because the codes are worked out from it. Empty until the first setup is done.
    secret: text(),
    // The one being set up, on a first or a new phone. It opens nothing yet.
    newSecret: text(),
    // The session that is setting it up. Only that one is shown the same key again.
    newSecretSessionId: bigint({ mode: 'number' }),
    // The half minute of the last code that was used, so that no code works twice.
    lastStep: bigint({ mode: 'number' }).notNull().default(0),
    // Wrong codes in a row, and when a lockout ends, as for passwords.
    failedCount: integer().notNull().default(0),
    lockedUntil: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('sign_in_codes_account_id_unique').on(table.accountId),
    check('sign_in_codes_failed_count_not_negative', sql`${table.failedCount} >= 0`),
  ],
);

/** What gets an admin in who lost their phone. Each works once, and only a hash is stored. */
export const backupCodes = pgTable(
  'backup_codes',
  {
    id: id(),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    codeHash: text().notNull(),
    usedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    unique('backup_codes_account_id_code_hash_unique').on(table.accountId, table.codeHash),
  ],
);

/** A browser that an admin asked not to be asked again on, for 30 days. Only a hash of its cookie is stored. */
export const trustedBrowsers = pgTable(
  'trusted_browsers',
  {
    id: id(),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    tokenHash: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    unique('trusted_browsers_account_id_token_hash_unique').on(table.accountId, table.tokenHash),
  ],
);
