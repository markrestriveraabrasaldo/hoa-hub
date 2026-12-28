import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa } from '../../test/hoas.js';
import { openTestDatabase } from '../../test/test-database.js';
import { areas, estates, hoaAreas, lots } from '../auth/auth.schema.js';
import { NotFoundError } from '../errors/app-errors.js';
import { checkGate, gatesForLot } from './gate-coverage.js';
import { gateCoverages, type GateKind, gates } from './gate-pass.schema.js';

type Owner = { readonly hoaId: number } | { readonly estateId: number };

const testDatabase = openTestDatabase();

function idOf(rows: readonly { readonly id: number }[]): number {
  const [row] = rows;
  if (row === undefined) {
    throw new Error('The database did not return the new row.');
  }
  return row.id;
}

function area(
  name: string,
  where: { readonly estateId?: number; readonly parentId?: number } = {},
): Promise<number> {
  const kind = where.parentId === undefined ? ('village' as const) : ('phase' as const);
  return testDatabase.across(async (tx) =>
    idOf(
      await tx
        .insert(areas)
        .values({ kind, name, ...where })
        .returning({ id: areas.id }),
    ),
  );
}

function gate(
  name: string,
  owner: Owner,
  areaIds: readonly number[],
  kind: GateKind = 'village',
): Promise<number> {
  return testDatabase.across(async (tx) => {
    const id = idOf(
      await tx
        .insert(gates)
        .values({ ...owner, kind, name })
        .returning({ id: gates.id }),
    );
    if (areaIds.length > 0) {
      await tx
        .insert(gateCoverages)
        .values(areaIds.map((areaId) => ({ ...owner, gateId: id, areaId })));
    }
    return id;
  });
}

/** An HOA that owns one area, with one lot. */
async function hoaWithLot(name: string, owns: number, lotArea: number | null = owns) {
  const { hoaId, lotIds } = await createHoa(testDatabase, name, ['Lot 1']);
  const lotId = lotIds[0] ?? 0;
  await testDatabase.across(async (tx) => {
    await tx.insert(hoaAreas).values({ hoaId, areaId: owns });
    await tx.update(lots).set({ areaId: lotArea }).where(eq(lots.id, lotId));
  });
  return { hoaId, lotId };
}

function moveLot(lotId: number, areaId: number | null): Promise<unknown> {
  return testDatabase.across((tx) => tx.update(lots).set({ areaId }).where(eq(lots.id, lotId)));
}

function check(gateId: number, lotId: number) {
  return testDatabase.across((tx) => checkGate(tx, { gateId, lotId }));
}

describe('whether a pass is valid at a gate', () => {
  /** In Greenwoods Estate: Maple Grove, one HOA with phases 4 to 6, and Aspen, with an HOA for each phase. */
  let estateId: number;
  let maple: number;
  let phase4: number;
  let phase5: number;
  let phase6: number;
  let aspen: number;
  let mapleHoa: { hoaId: number; lotId: number };

  beforeEach(async () => {
    await testDatabase.reset();
    estateId = await testDatabase.across(async (tx) =>
      idOf(
        await tx
          .insert(estates)
          .values({ name: 'Greenwoods Estate' })
          .returning({ id: estates.id }),
      ),
    );
    maple = await area('Maple Grove', { estateId });
    phase4 = await area('Phase 4', { parentId: maple });
    phase5 = await area('Phase 5', { parentId: maple });
    phase6 = await area('Phase 6', { parentId: maple });
    aspen = await area('Aspen', { estateId });
    mapleHoa = await hoaWithLot('Maple Grove HOA', maple, phase5);
  });

  afterAll(async () => {
    await testDatabase.close();
  });

  it('says yes at a gate that covers the phase of the lot', async () => {
    const north = await gate('North Gate', mapleHoa, [phase4, phase5]);

    expect(await check(north, mapleHoa.lotId)).toEqual({ valid: true });
  });

  it('names the right gate at a gate that covers other phases', async () => {
    const north = await gate('North Gate', mapleHoa, [phase4, phase5]);
    const south = await gate('South Gate', mapleHoa, [phase6]);
    // It covers the lot too, but the visitor is past it.
    await gate('East Outer Gate', { estateId }, [maple], 'outer');
    await moveLot(mapleHoa.lotId, phase6);

    expect(await check(north, mapleHoa.lotId)).toEqual({
      valid: false,
      rightGates: [{ id: south, name: 'South Gate' }],
    });
  });

  it('says yes in every phase at a gate that covers the whole village, once for each gate', async () => {
    const main = await gate('Main Gate', mapleHoa, [maple, phase5]);

    for (const phase of [phase4, phase5, phase6]) {
      await moveLot(mapleHoa.lotId, phase);
      expect(await check(main, mapleHoa.lotId)).toEqual({ valid: true });
    }
    await moveLot(mapleHoa.lotId, phase5);
    expect(await testDatabase.across((tx) => gatesForLot(tx, mapleHoa.lotId, 'village'))).toEqual([
      { id: main, name: 'Main Gate' },
    ]);
  });

  it('says yes at an outer gate for each HOA inside, and names another outer gate at one that does not cover the lot', async () => {
    const phase3b = await area('Phase 3B', { parentId: aspen });
    const { lotId } = await hoaWithLot('Aspen 3B', phase3b);
    const east = await gate('East Outer Gate', { estateId }, [maple, aspen], 'outer');
    const west = await gate('West Outer Gate', { estateId }, [maple], 'outer');

    expect(await check(east, lotId)).toEqual({ valid: true });
    expect(await check(east, mapleHoa.lotId)).toEqual({ valid: true });
    expect(await check(west, lotId)).toEqual({
      valid: false,
      rightGates: [{ id: east, name: 'East Outer Gate' }],
    });
  });

  it('says yes at a gate that several HOAs of a village share', async () => {
    const phase3a = await area('Phase 3A', { parentId: aspen });
    const phase3b = await area('Phase 3B', { parentId: aspen });
    const one = await hoaWithLot('Aspen 3A', phase3a);
    const other = await hoaWithLot('Aspen 3B', phase3b);
    const shared = await gate('Aspen Gate', { estateId }, [aspen]);
    const own = await gate('3A Gate', one, [phase3a]);

    expect(await check(shared, one.lotId)).toEqual({ valid: true });
    expect(await check(shared, other.lotId)).toEqual({ valid: true });
    expect(await check(own, other.lotId)).toEqual({
      valid: false,
      rightGates: [{ id: shared, name: 'Aspen Gate' }],
    });
  });

  it('works in a village with no estate, which may have the name of another village', async () => {
    const lone = await area('Maple Grove');
    const { hoaId, lotId } = await hoaWithLot('Lone Maple HOA', lone);
    const main = await gate('Main Gate', { hoaId }, [lone]);
    const elsewhere = await gate('North Gate', mapleHoa, [maple]);

    expect(await check(main, lotId)).toEqual({ valid: true });
    expect(await check(elsewhere, lotId)).toEqual({
      valid: false,
      rightGates: [{ id: main, name: 'Main Gate' }],
    });
    expect(await testDatabase.across((tx) => gatesForLot(tx, lotId, 'outer'))).toEqual([]);
  });

  it('goes by the area the lot is in now', async () => {
    const north = await gate('North Gate', mapleHoa, [phase5]);
    expect(await check(north, mapleHoa.lotId)).toEqual({ valid: true });

    for (const somewhereElse of [phase6, maple, null]) {
      await moveLot(mapleHoa.lotId, somewhereElse);
      expect(await check(north, mapleHoa.lotId)).toEqual({ valid: false, rightGates: [] });
    }
  });

  it('no longer counts an area that the HOA of the gate was unlinked from', async () => {
    const main = await gate('Main Gate', mapleHoa, [maple]);
    const phaseGate = await gate('Phase Gate', mapleHoa, [phase5]);
    // The HOA keeps only phase 5 of the village.
    await testDatabase.across((tx) =>
      tx.update(hoaAreas).set({ areaId: phase5 }).where(eq(hoaAreas.hoaId, mapleHoa.hoaId)),
    );

    expect(await check(main, mapleHoa.lotId)).toEqual({
      valid: false,
      rightGates: [{ id: phaseGate, name: 'Phase Gate' }],
    });
  });

  it('knows no gate that does not exist', async () => {
    await expect(check(999, mapleHoa.lotId)).rejects.toBeInstanceOf(NotFoundError);
  });
});
