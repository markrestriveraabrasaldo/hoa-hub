import { sql } from 'drizzle-orm';
import { bigint, check, index, pgTable, text, unique } from 'drizzle-orm/pg-core';
import { areas, hoas, memberships, sessions } from '../auth/auth.schema.js';
import { createdAt, hoaRowSecurity, id } from '../database/columns.js';

/** A gate of an HOA (add-gate-pass, Decision 2). Gates of an estate come with the Estate Admin role. */
export const gates = pgTable(
  'gates',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    name: text().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    // Also the index on the foreign key (DB-6).
    unique('gates_hoa_id_name_unique').on(table.hoaId, table.name),
    check('gates_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 100`),
    hoaRowSecurity('gates_hoa_scope', table.hoaId),
  ],
);

/**
 * The villages and phases a gate serves. A row counts only while the HOA owns
 * the area: a Product Owner can unlink an area without knowing about gates.
 */
export const gateCoverages = pgTable(
  'gate_coverages',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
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
    index('gate_coverages_hoa_id_index').on(table.hoaId),
    index('gate_coverages_area_id_index').on(table.areaId),
    hoaRowSecurity('gate_coverages_hoa_scope', table.hoaId),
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
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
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
    index('guard_assignments_hoa_id_index').on(table.hoaId),
    index('guard_assignments_membership_id_index').on(table.membershipId),
    hoaRowSecurity('guard_assignments_hoa_scope', table.hoaId),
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
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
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
    index('gate_duties_hoa_id_index').on(table.hoaId),
    index('gate_duties_assignment_id_index').on(table.assignmentId),
    hoaRowSecurity('gate_duties_hoa_scope', table.hoaId),
  ],
);
