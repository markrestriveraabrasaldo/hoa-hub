import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  accounts,
  areas,
  estates,
  hoas,
  lots,
  memberships,
  sessions,
} from '../auth/auth.schema.js';
import { createdAt, hoaRowSecurity, id, ownerRowSecurity, updatedAt } from '../database/columns.js';

/** The HOA or the estate that a row belongs to: exactly one of the two. */
const owner = () => ({
  hoaId: bigint({ mode: 'number' }).references(() => hoas.id),
  estateId: bigint({ mode: 'number' }).references(() => estates.id),
});

function oneOwner(tableName: string, table: { hoaId: AnyPgColumn; estateId: AnyPgColumn }) {
  return check(`${tableName}_one_owner`, sql`num_nonnulls(${table.hoaId}, ${table.estateId}) = 1`);
}

/** An outer gate stands at the edge of an estate. Every other gate is at a village. */
export const GATE_KINDS = ['outer', 'village'] as const;
export type GateKind = (typeof GATE_KINDS)[number];

/** A gate of an HOA, or of an estate (add-gate-pass, Decision 2). */
export const gates = pgTable(
  'gates',
  {
    id: id(),
    ...owner(),
    kind: text({ enum: GATE_KINDS }).notNull(),
    name: text().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    oneOwner('gates', table),
    check(
      'gates_kind_valid',
      sql`${table.kind} = 'village' OR (${table.kind} = 'outer' AND ${table.estateId} IS NOT NULL)`,
    ),
    // Both are also the index on their foreign key (DB-6).
    unique('gates_hoa_id_name_unique').on(table.hoaId, table.name),
    unique('gates_estate_id_name_unique').on(table.estateId, table.name),
    check('gates_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 100`),
    ownerRowSecurity('gates_hoa_scope', table.hoaId, table.estateId),
  ],
);

/**
 * The villages and phases a gate serves. For an HOA's gate a row
 * counts only while the HOA owns the area: a Product Owner can unlink an area
 * without knowing about gates.
 */
export const gateCoverages = pgTable(
  'gate_coverages',
  {
    id: id(),
    ...owner(),
    gateId: bigint({ mode: 'number' })
      .notNull()
      .references(() => gates.id),
    areaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => areas.id),
    createdAt: createdAt(),
  },
  (table) => [
    unique('gate_coverages_gate_id_area_id_unique').on(table.gateId, table.areaId),
    oneOwner('gate_coverages', table),
    index('gate_coverages_hoa_id_index').on(table.hoaId),
    index('gate_coverages_estate_id_index').on(table.estateId),
    index('gate_coverages_area_id_index').on(table.areaId),
    ownerRowSecurity('gate_coverages_hoa_scope', table.hoaId, table.estateId),
  ],
);

/**
 * A guard who may work at a gate. It points at their membership and not their
 * account, so a guard who is removed and comes back starts with no gates.
 */
export const guardAssignments = pgTable(
  'guard_assignments',
  {
    id: id(),
    ...owner(),
    gateId: bigint({ mode: 'number' })
      .notNull()
      .references(() => gates.id),
    membershipId: bigint({ mode: 'number' })
      .notNull()
      .references(() => memberships.id),
    createdAt: createdAt(),
  },
  (table) => [
    unique('guard_assignments_gate_id_membership_id_unique').on(table.gateId, table.membershipId),
    oneOwner('guard_assignments', table),
    index('guard_assignments_hoa_id_index').on(table.hoaId),
    index('guard_assignments_estate_id_index').on(table.estateId),
    index('guard_assignments_membership_id_index').on(table.membershipId),
    ownerRowSecurity('guard_assignments_hoa_scope', table.hoaId, table.estateId),
  ],
);

/**
 * The gate a guard is on duty at, on the phone they signed in on. It ends by
 * itself when they sign out, or when an admin takes them off the gate.
 */
export const gateDuties = pgTable(
  'gate_duties',
  {
    id: id(),
    ...owner(),
    sessionId: bigint({ mode: 'number' })
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    assignmentId: bigint({ mode: 'number' })
      .notNull()
      .references(() => guardAssignments.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [
    unique('gate_duties_session_id_unique').on(table.sessionId),
    oneOwner('gate_duties', table),
    index('gate_duties_hoa_id_index').on(table.hoaId),
    index('gate_duties_estate_id_index').on(table.estateId),
    index('gate_duties_assignment_id_index').on(table.assignmentId),
    ownerRowSecurity('gate_duties_hoa_scope', table.hoaId, table.estateId),
  ],
);

export const PASS_TYPES = ['guest', 'delivery', 'service', 'construction'] as const;
export type PassType = (typeof PASS_TYPES)[number];

/** `not_approved` is a pass that still waited for approval when it started. */
export const PASS_STATUSES = [
  'waiting_approval',
  'active',
  'rejected',
  'not_approved',
  'cancelled',
  'ended',
] as const;
export type PassStatus = (typeof PASS_STATUSES)[number];

export const MAX_PEOPLE = 20;

/** What stands for the name of a visitor whose details were erased (`visitor-privacy.service.ts`). */
export const ERASED_VISITOR = 'Visitor';

/**
 * A visitor's pass for one lot (add-gate-pass, Decision 4). Where it is valid
 * follows the area the lot is in now (`gate-coverage.ts`).
 */
export const passes = pgTable(
  'passes',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    lotId: bigint({ mode: 'number' }).notNull(),
    createdByAccountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    visitorName: text().notNull(),
    type: text({ enum: PASS_TYPES }).notNull(),
    note: text(),
    people: integer().notNull(),
    plateNumber: text(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    // One entry a day, instead of one entry.
    multiDay: boolean().notNull(),
    // What was decided. `statusAt` in `passes.service.ts` adds what time does to it.
    status: text({ enum: PASS_STATUSES }).notNull(),
    // The admin who approved or rejected it. Empty for a pass that needed nobody.
    reviewedByAccountId: bigint({ mode: 'number' }).references(() => accounts.id),
    reviewedAt: timestamp({ withTimezone: true }),
    // Erased with the visitor's details, and only then is a rejected pass without one.
    rejectionReason: text(),
    // The codes themselves are nowhere in the database (`pass-codes.ts`).
    codeSeed: text().notNull(),
    linkTokenHash: text().notNull(),
    backupCodeHash: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: 'passes_lot_id_hoa_id_fk',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }),
    unique('passes_link_token_hash_unique').on(table.linkTokenHash),
    unique('passes_backup_code_hash_unique').on(table.backupCodeHash),
    index('passes_hoa_id_lot_id_ends_at_index').on(table.hoaId, table.lotId, table.endsAt),
    index('passes_lot_id_index').on(table.lotId),
    // For the job that erases and deletes across every HOA.
    index('passes_ends_at_index').on(table.endsAt),
    index('passes_created_by_account_id_index').on(table.createdByAccountId),
    index('passes_reviewed_by_account_id_index').on(table.reviewedByAccountId),
    check('passes_visitor_name_length', sql`char_length(${table.visitorName}) BETWEEN 1 AND 100`),
    check('passes_note_length', sql`char_length(${table.note}) BETWEEN 1 AND 200`),
    check('passes_plate_number_valid', sql`${table.plateNumber} ~ '^[A-Z0-9]{1,10}$'`),
    check(
      'passes_rejection_reason_valid',
      sql`(${table.status} = 'rejected' OR ${table.rejectionReason} IS NULL) AND (${table.status} <> 'rejected' OR ${table.rejectionReason} IS NOT NULL OR ${table.visitorName} = ${sql.raw(`'${ERASED_VISITOR}'`)}) AND char_length(${table.rejectionReason}) BETWEEN 1 AND 500`,
    ),
    check('passes_people_valid', sql`${table.people} BETWEEN 1 AND ${sql.raw(String(MAX_PEOPLE))}`),
    check(
      'passes_type_valid',
      sql`${table.type} IN ('guest', 'delivery', 'service', 'construction')`,
    ),
    check(
      'passes_status_valid',
      sql`${table.status} IN ('waiting_approval', 'active', 'rejected', 'not_approved', 'cancelled', 'ended')`,
    ),
    check(
      'passes_times_valid',
      sql`${table.endsAt} > ${table.startsAt} AND ${table.endsAt} <= ${table.startsAt} + CASE WHEN ${table.multiDay} THEN interval '168 hours' ELSE interval '24 hours' END`,
    ),
    hoaRowSecurity('passes_hoa_scope', table.hoaId),
  ],
);

/** Which passes an HOA's admins approve first (add-gate-pass, Decision 4). An HOA without a row has the defaults. */
export const passSettings = pgTable(
  'pass_settings',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    // Besides Construction, which always needs approval and so is not stored.
    needsApproval: text({ enum: PASS_TYPES })
      .array()
      .notNull()
      .default(sql`'{}'`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('pass_settings_hoa_id_unique').on(table.hoaId),
    check(
      'pass_settings_needs_approval_valid',
      sql`${table.needsApproval} <@ ARRAY['guest', 'delivery', 'service']`,
    ),
    hoaRowSecurity('pass_settings_hoa_scope', table.hoaId),
  ],
);

/** How many passes a member can have at once that can still be used. */
export const USUAL_PASS_LIMIT = 20;
export const MOST_PASS_LIMIT = 500;

/** A lot whose members can have more passes at once, such as for a party. A lot without a row has the usual limit. */
export const lotPassLimits = pgTable(
  'lot_pass_limits',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    lotId: bigint({ mode: 'number' }).notNull(),
    activePasses: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    // A lot can still be removed when all it has is a limit.
    foreignKey({
      name: 'lot_pass_limits_lot_id_hoa_id_fk',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }).onDelete('cascade'),
    unique('lot_pass_limits_lot_id_unique').on(table.lotId),
    index('lot_pass_limits_hoa_id_index').on(table.hoaId),
    check(
      'lot_pass_limits_active_passes_valid',
      sql`${table.activePasses} BETWEEN ${sql.raw(String(USUAL_PASS_LIMIT))} AND ${sql.raw(String(MOST_PASS_LIMIT))}`,
    ),
    hoaRowSecurity('lot_pass_limits_hoa_scope', table.hoaId),
  ],
);

export const VISIT_STATUSES = ['in', 'out', 'closed_no_checkout'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

/**
 * A visitor who came in on a pass: once, or once a day on a multi-day pass
 * (add-gate-pass, Decision 5). The gate writes it at check-in.
 */
export const visits = pgTable(
  'visits',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    passId: bigint({ mode: 'number' })
      .notNull()
      .references(() => passes.id),
    // On a calendar where the HOA is.
    day: date().notNull(),
    status: text({ enum: VISIT_STATUSES }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('visits_pass_id_day_unique').on(table.passId, table.day),
    index('visits_hoa_id_index').on(table.hoaId),
    check('visits_status_valid', sql`${table.status} IN ('in', 'out', 'closed_no_checkout')`),
    hoaRowSecurity('visits_hoa_scope', table.hoaId),
  ],
);

export const GATE_EVENT_KINDS = ['check_in', 'check_out', 'refused'] as const;
export type GateEventKind = (typeof GATE_EVENT_KINDS)[number];

export const REFUSAL_REASONS = [
  'name_mismatch',
  'no_id',
  'too_many_people',
  'refused_id_check',
  'other',
] as const;
export type RefusalReason = (typeof REFUSAL_REASONS)[number];
export const MAX_REFUSAL_NOTE = 200;

/** What a guard recorded of a pass at one gate (add-gate-pass, Decision 5). `createdAt` is when. */
export const gateEvents = pgTable(
  'gate_events',
  {
    id: id(),
    // The HOA of the lot that was visited. The gate can be the estate's.
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    passId: bigint({ mode: 'number' })
      .notNull()
      .references(() => passes.id),
    // Empty for a refusal, which is no visit.
    visitId: bigint({ mode: 'number' }).references(() => visits.id),
    gateId: bigint({ mode: 'number' })
      .notNull()
      .references(() => gates.id),
    // Its name at that moment: the HOA can't read a gate of the estate, and a gate can get another name.
    gateName: text().notNull(),
    guardAccountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    kind: text({ enum: GATE_EVENT_KINDS }).notNull(),
    // Why entry was refused. The note says what `other` was, until the visitor's details are erased.
    reason: text({ enum: REFUSAL_REASONS }),
    note: text(),
    // Made up by the guard's phone, so that sending the same thing twice does it once.
    requestKey: uuid(),
    createdAt: createdAt(),
  },
  (table) => [
    // One check-in for each gate, also when two phones send it at once.
    uniqueIndex('gate_events_one_check_in')
      .on(table.visitId, table.gateId)
      .where(sql`${table.kind} = 'check_in'`),
    // And one check-out.
    uniqueIndex('gate_events_one_check_out')
      .on(table.visitId, table.gateId)
      .where(sql`${table.kind} = 'check_out'`),
    unique('gate_events_request_key_unique').on(table.guardAccountId, table.requestKey),
    index('gate_events_visit_id_index').on(table.visitId),
    index('gate_events_pass_id_index').on(table.passId),
    index('gate_events_hoa_id_created_at_index').on(table.hoaId, table.createdAt),
    index('gate_events_gate_id_created_at_index').on(table.gateId, table.createdAt),
    check('gate_events_kind_valid', sql`${table.kind} IN ('check_in', 'check_out', 'refused')`),
    check('gate_events_visit_valid', sql`(${table.kind} = 'refused') = (${table.visitId} IS NULL)`),
    check(
      'gate_events_reason_valid',
      sql`(${table.kind} = 'refused') = (${table.reason} IS NOT NULL) AND ${table.reason} IN ('name_mismatch', 'no_id', 'too_many_people', 'refused_id_check', 'other')`,
    ),
    check(
      'gate_events_note_valid',
      sql`(${table.reason} IS NOT DISTINCT FROM 'other' OR ${table.note} IS NULL) AND char_length(${table.note}) BETWEEN 1 AND ${sql.raw(String(MAX_REFUSAL_NOTE))}`,
    ),
    check('gate_events_gate_name_length', sql`char_length(${table.gateName}) BETWEEN 1 AND 100`),
    hoaRowSecurity('gate_events_hoa_scope', table.hoaId),
  ],
);

export const ID_TYPES = [
  'drivers_license',
  'national_id',
  'passport',
  'company_id',
  'other',
] as const;
export type IdType = (typeof ID_TYPES)[number];

/** One ID that a guard looked at before a check-in. Its number, the name on it and a photo are never kept. */
export const idChecks = pgTable(
  'id_checks',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    gateEventId: bigint({ mode: 'number' })
      .notNull()
      .references(() => gateEvents.id),
    idType: text({ enum: ID_TYPES }).notNull(),
  },
  (table) => [
    index('id_checks_hoa_id_index').on(table.hoaId),
    index('id_checks_gate_event_id_index').on(table.gateEventId),
    check(
      'id_checks_id_type_valid',
      sql`${table.idType} IN ('drivers_license', 'national_id', 'passport', 'company_id', 'other')`,
    ),
    hoaRowSecurity('id_checks_hoa_scope', table.hoaId),
  ],
);

/**
 * A visit from the paper logbook that an admin entered later, such as after
 * the gate had no connection. It has no pass, and it always shows as "from
 * logbook". `createdAt` is when it was entered.
 */
export const logbookEntries = pgTable(
  'logbook_entries',
  {
    id: id(),
    // The HOA of the lot that was visited. The gate can be the estate's.
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    lotId: bigint({ mode: 'number' }).notNull(),
    gateId: bigint({ mode: 'number' })
      .notNull()
      .references(() => gates.id),
    // As in `gate_events`.
    gateName: text().notNull(),
    visitorName: text().notNull(),
    cameInAt: timestamp({ withTimezone: true }).notNull(),
    // Empty when the logbook does not say.
    leftAt: timestamp({ withTimezone: true }),
    enteredByAccountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    requestKey: uuid().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: 'logbook_entries_lot_id_hoa_id_fk',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }),
    unique('logbook_entries_request_key_unique').on(table.enteredByAccountId, table.requestKey),
    index('logbook_entries_hoa_id_came_in_at_index').on(table.hoaId, table.cameInAt),
    index('logbook_entries_gate_id_came_in_at_index').on(table.gateId, table.cameInAt),
    index('logbook_entries_lot_id_index').on(table.lotId),
    index('logbook_entries_came_in_at_index').on(table.cameInAt),
    check(
      'logbook_entries_visitor_name_length',
      sql`char_length(${table.visitorName}) BETWEEN 1 AND 100`,
    ),
    check('logbook_entries_times_valid', sql`${table.leftAt} > ${table.cameInAt}`),
    hoaRowSecurity('logbook_entries_hoa_scope', table.hoaId),
  ],
);

/**
 * Scans of a guard that found no pass, for the guessing limit (Decision 8).
 * Rows count for 5 minutes and are deleted by the next scan of anyone.
 */
export const wrongScans = pgTable(
  'wrong_scans',
  {
    id: id(),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    // The one too many: scanning is paused for as long as this row counts.
    pauses: boolean().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('wrong_scans_account_id_index').on(table.accountId),
    index('wrong_scans_created_at_index').on(table.createdAt),
  ],
);

/** What a notification is about. Ids and no names of people, whose details can be erased later. */
export type GateNews =
  | { readonly kind: 'scans_paused'; readonly gateName: string; readonly guardAccountId: number }
  | {
      readonly kind: 'checked_in' | 'checked_out' | 'entry_refused';
      readonly gateEventId: number;
    }
  | {
      readonly kind: 'pass_approved' | 'pass_rejected' | 'pass_not_approved';
      readonly passId: number;
    };

/**
 * A message in the app for one person (Decision 9), saved in the transaction
 * that it is about. It is also emailed, by a job that tries again.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    ...owner(),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    news: jsonb().$type<GateNews>().notNull(),
    // When the job may send the email. Empty once there is nothing left to send.
    emailAfter: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    oneOwner('notifications', table),
    index('notifications_hoa_id_index').on(table.hoaId),
    index('notifications_estate_id_index').on(table.estateId),
    index('notifications_account_id_created_at_index').on(table.accountId, table.createdAt),
    index('notifications_email_after_index')
      .on(table.emailAfter)
      .where(sql`${table.emailAfter} IS NOT NULL`),
    ownerRowSecurity('notifications_hoa_scope', table.hoaId, table.estateId),
  ],
);
