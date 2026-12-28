import { sql } from 'drizzle-orm';
import { type AnyPgColumn, bigint, check, index, pgTable, text, unique } from 'drizzle-orm/pg-core';
import { areas, estates, hoas, memberships, sessions } from '../auth/auth.schema.js';
import { createdAt, id, ownerRowSecurity } from '../database/columns.js';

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
