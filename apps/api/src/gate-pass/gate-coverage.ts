import { and, asc, eq, exists, isNotNull, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Named } from '../auth/areas.service.js';
import { areas, hoaAreas, lots } from '../auth/auth.schema.js';
import type { Transaction } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import { gateCoverages, type GateKind, gates } from './gate-pass.schema.js';

/** Whether a pass for a lot may be used at a gate, and if not, at which gates it may. */
export type GateAnswer =
  | { readonly valid: true }
  /** For "Wrong gate, use the South Gate". Empty when no gate of this kind covers the lot. */
  | { readonly valid: false; readonly rightGates: readonly Named[] };

const lotAreas = alias(areas, 'lot_areas');
const coveredAreas = alias(areas, 'covered_areas');

/**
 * Checks a pass's lot against a gate (add-gate-pass, Decision 2). It reads the
 * lot's area and the gate's coverage as they are now, so a change to either
 * counts from the next scan.
 *
 * `tx` must see all HOAs: a gate of an estate covers lots of many HOAs.
 */
export async function checkGate(
  tx: Transaction,
  { gateId, lotId }: { readonly gateId: number; readonly lotId: number },
): Promise<GateAnswer> {
  const [gate] = await tx.select({ kind: gates.kind }).from(gates).where(eq(gates.id, gateId));
  if (gate === undefined) {
    throw new NotFoundError();
  }
  // Only gates of the same kind: a visitor at the village needs another
  // village gate, not the outer gate they already came through.
  const rightGates = await gatesForLot(tx, lotId, gate.kind);
  return rightGates.some(({ id }) => id === gateId)
    ? { valid: true }
    : { valid: false, rightGates };
}

/**
 * The gates of this kind that cover the lot's area or the village above it, by
 * name. `tx` must see all HOAs.
 */
export function gatesForLot(tx: Transaction, lotId: number, kind: GateKind): Promise<Named[]> {
  const coversLot = tx
    .select({ id: gateCoverages.id })
    .from(gateCoverages)
    .innerJoin(coveredAreas, eq(coveredAreas.id, gateCoverages.areaId))
    .innerJoin(lots, eq(lots.id, lotId))
    .innerJoin(lotAreas, eq(lotAreas.id, lots.areaId))
    // An HOA's gate only counts for an area while that HOA owns it, by itself or through its village.
    .leftJoin(
      hoaAreas,
      and(
        eq(hoaAreas.hoaId, gates.hoaId),
        or(eq(hoaAreas.areaId, coveredAreas.id), eq(hoaAreas.areaId, coveredAreas.parentId)),
      ),
    )
    .where(
      and(
        eq(gateCoverages.gateId, gates.id),
        or(eq(coveredAreas.id, lotAreas.id), eq(coveredAreas.id, lotAreas.parentId)),
        or(isNotNull(gates.estateId), isNotNull(hoaAreas.id)),
      ),
    );
  return tx
    .select({ id: gates.id, name: gates.name })
    .from(gates)
    .where(and(eq(gates.kind, kind), exists(coversLot)))
    .orderBy(sql`${gates.name} COLLATE natural_order`, asc(gates.id));
}

/** The lots that a gate of an estate covers, as a condition on `lots`. `tx` must see all HOAs. */
export function gateCoversLot(tx: Transaction, gateId: number): SQL {
  return exists(
    tx
      .select({ id: gateCoverages.id })
      .from(gateCoverages)
      .innerJoin(lotAreas, eq(lotAreas.id, lots.areaId))
      .where(
        and(
          eq(gateCoverages.gateId, gateId),
          or(eq(gateCoverages.areaId, lotAreas.id), eq(gateCoverages.areaId, lotAreas.parentId)),
        ),
      ),
  );
}
