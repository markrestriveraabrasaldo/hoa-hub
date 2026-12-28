import { areas, estates, hoaAreas } from '../auth/auth.schema.js';
import type { Owner, Transaction } from '../auth/hoa-scope.js';
import { gateCoverages, gates, guardAssignments } from '../gate-pass/gate-pass.schema.js';
import { type SeedEstate, type SeedGate, type SeedHoa, type SeedVillage } from './seed-data.js';

/** What was seeded, by the name that `seed-data.ts` gives it. A phase is `Greenfield Village, Phase 1`. */
export interface SeededAreas {
  readonly estateIds: ReadonlyMap<string, number>;
  readonly areaIds: ReadonlyMap<string, number>;
}

export async function seedAreas(
  tx: Transaction,
  allEstates: readonly SeedEstate[],
  villages: readonly SeedVillage[],
): Promise<SeededAreas> {
  const estateIds = new Map<string, number>();
  for (const { name } of allEstates) {
    const [estate] = await tx.insert(estates).values({ name }).returning({ id: estates.id });
    estateIds.set(name, created(estate));
  }
  const areaIds = new Map<string, number>();
  for (const { name, estate, phases } of villages) {
    const estateId = estate === null ? null : idOf(estateIds, estate);
    const [village] = await tx
      .insert(areas)
      .values({ kind: 'village', name, estateId })
      .returning({ id: areas.id });
    const parentId = created(village);
    areaIds.set(name, parentId);
    for (const phase of phases) {
      const [row] = await tx
        .insert(areas)
        .values({ kind: 'phase', name: phase, parentId })
        .returning({ id: areas.id });
      areaIds.set(`${name}, ${phase}`, created(row));
    }
  }
  return { estateIds, areaIds };
}

/** Links an HOA to its area. Gives back where each of its lots is. */
export async function seedHoaArea(
  tx: Transaction,
  { areaIds }: SeededAreas,
  hoaId: number,
  { area, lots }: SeedHoa,
): Promise<(lot: string) => number> {
  await tx.insert(hoaAreas).values({ hoaId, areaId: idOf(areaIds, area) });
  const phases = [...areaIds.keys()].filter((name) => name.startsWith(`${area}, `));
  const areaOf = (lot: string): string =>
    // `Phase 1, Lot 4` is in `Greenfield Village, Phase 1`.
    phases.length === 0 ? area : `${area}, ${lot.split(', ')[0] ?? ''}`;
  const idByLot = new Map(lots.map((lot) => [lot, idOf(areaIds, areaOf(lot))]));
  return (lot) => idOf(idByLot, lot);
}

/** The gates of one HOA or estate. `guardIds` holds its guards' memberships, by name. */
export async function seedGates(
  tx: Transaction,
  { areaIds }: SeededAreas,
  owner: Owner,
  toAdd: readonly SeedGate[],
  guardIds: ReadonlyMap<string, number>,
): Promise<void> {
  for (const { name, kind, covers, guards } of toAdd) {
    const [gate] = await tx
      .insert(gates)
      .values({ ...owner, kind, name })
      .returning({ id: gates.id });
    const gateId = created(gate);
    await tx
      .insert(gateCoverages)
      .values(covers.map((area) => ({ ...owner, gateId, areaId: idOf(areaIds, area) })));
    await tx
      .insert(guardAssignments)
      .values(guards.map((who) => ({ ...owner, gateId, membershipId: idOf(guardIds, who) })));
  }
}

function idOf(ids: ReadonlyMap<string, number>, name: string): number {
  const id = ids.get(name);
  if (id === undefined) {
    throw new Error(`Seed data uses a name that it does not have: ${name}`);
  }
  return id;
}

function created(row: { readonly id: number } | undefined): number {
  if (row === undefined) {
    throw new Error('The database did not return the new row.');
  }
  return row.id;
}
