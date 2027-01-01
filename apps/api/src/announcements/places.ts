import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { areas, lots, memberships } from '../auth/auth.schema.js';
import type { HoaData } from '../auth/hoa-scope.js';
import { InvalidInputError } from '../errors/app-errors.js';
import { announcementPlaces } from './announcements.schema.js';

/** A post goes to at most this many phases and blocks (add-posts-for-phases-and-blocks, "Bad input"). */
export const MAX_PLACES = 50;
/** With fewer residents in its places than this, nobody is told how many have seen a post (Decision 8). */
export const SMALL_GROUP = 5;

/** A whole phase when it has no block. A block without an area is one of lots that are in no area. */
const placeSchema = z
  .strictObject({
    areaId: z.number().int().positive().nullable(),
    block: z.string().trim().min(1).max(100).nullable(),
  })
  .refine(({ areaId, block }) => areaId !== null || block !== null);
export type Place = z.infer<typeof placeSchema>;

/** The places come in one field of the form, as JSON. */
export const placesSchema = z
  .string()
  .max(20_000)
  .transform((text, context): unknown => {
    try {
      return JSON.parse(text);
    } catch {
      context.addIssue({ code: 'custom', message: 'Choose phases or blocks from the list.' });
      return z.NEVER;
    }
  })
  .pipe(
    z
      .array(placeSchema, 'Choose phases or blocks from the list.')
      .max(MAX_PLACES, `Choose at most ${String(MAX_PLACES)}, or pick whole phases.`),
  );

/** One phase, or the village when it has no phases, with the blocks that its lot names have. */
export interface AreaChoice {
  /** Empty for the lots that are in no area. They can only be picked by block. */
  readonly areaId: number | null;
  readonly name: string | null;
  /** How many residents live there now. */
  readonly residents: number;
  readonly blocks: readonly { readonly block: string; readonly residents: number }[];
}

/** What an admin picks the places of a post from. Counts only, never names of people. */
export interface PlaceChoices {
  readonly areas: readonly AreaChoice[];
  readonly lotsWithoutBlock: number;
  readonly guards: number;
}

const villages = alias(areas, 'villages');

/** The choices, out of the lots of the HOA as they are now (Decision 5). */
export async function placeChoices(data: HoaData): Promise<PlaceChoices> {
  const { tx } = data;
  const rows = await tx
    .select({
      areaId: lots.areaId,
      areaName: areas.name,
      villageName: villages.name,
      block: lots.block,
      lots: sql<number>`count(DISTINCT ${lots.id})::int`,
      residents: sql<number>`count(${memberships.id})::int`,
    })
    .from(lots)
    .leftJoin(areas, eq(areas.id, lots.areaId))
    .leftJoin(villages, eq(villages.id, areas.parentId))
    .leftJoin(
      memberships,
      data.owns(
        memberships,
        eq(memberships.lotId, lots.id),
        eq(memberships.status, 'active'),
        eq(memberships.role, 'hoa_member'),
      ),
    )
    .where(data.owns(lots))
    .groupBy(lots.areaId, areas.name, villages.name, lots.block)
    .orderBy(
      sql`${villages.name} COLLATE natural_order NULLS FIRST`,
      sql`${areas.name} COLLATE natural_order NULLS LAST`,
      lots.areaId,
      sql`${lots.block} COLLATE natural_order NULLS LAST`,
    );
  const hasSeveralVillages = await inSeveralVillages(data);
  const found = new Map<number | null, { name: string | null; rows: typeof rows }>();
  for (const row of rows) {
    const area = found.get(row.areaId) ?? {
      name:
        row.areaName === null ? null : areaWords(row.areaName, row.villageName, hasSeveralVillages),
      rows: [],
    };
    area.rows.push(row);
    found.set(row.areaId, area);
  }
  return {
    areas: [...found].map(([areaId, area]) => ({
      areaId,
      name: area.name,
      residents: sum(area.rows.map(({ residents }) => residents)),
      blocks: area.rows.flatMap(({ block, residents }) =>
        block === null ? [] : [{ block, residents }],
      ),
    })),
    lotsWithoutBlock: sum(rows.filter(({ block }) => block === null).map((row) => row.lots)),
    guards: await tx.$count(
      memberships,
      data.owns(memberships, eq(memberships.status, 'active'), eq(memberships.role, 'security')),
    ),
  };
}

/**
 * The places without doubles, when the HOA has a lot in each of them now. One
 * that is not there and one of another HOA get the same answer (Decision 5).
 */
export async function checkPlaces(data: HoaData, places: readonly Place[]): Promise<Place[]> {
  const known = await data.tx
    .selectDistinct({ areaId: lots.areaId, block: lots.block })
    .from(lots)
    .where(data.owns(lots));
  const picked = new Map<string, Place>();
  for (const place of places) {
    const isThere = known.some(
      (one) => one.areaId === place.areaId && (place.block === null || one.block === place.block),
    );
    if (!isThere) {
      throw new InvalidInputError([
        { field: 'places', message: 'A phase or block is not there any more. Choose again.' },
      ]);
    }
    picked.set(JSON.stringify([place.areaId, place.block]), place);
  }
  return [...picked.values()];
}

/** What people call the places of these posts, such as `Phase 2` and `Phase 1, Block 5`, in order. */
export async function placeNames(
  data: HoaData,
  announcementIds: readonly number[],
): Promise<ReadonlyMap<number, readonly string[]>> {
  const names = new Map<number, string[]>();
  if (announcementIds.length === 0) {
    return names;
  }
  const rows = await data.tx
    .select({
      announcementId: announcementPlaces.announcementId,
      block: announcementPlaces.block,
      kind: areas.kind,
      areaName: areas.name,
      villageName: villages.name,
    })
    .from(announcementPlaces)
    .leftJoin(areas, eq(areas.id, announcementPlaces.areaId))
    .leftJoin(villages, eq(villages.id, areas.parentId))
    .where(
      data.owns(
        announcementPlaces,
        inArray(announcementPlaces.announcementId, [...announcementIds]),
      ),
    )
    .orderBy(
      sql`${villages.name} COLLATE natural_order NULLS FIRST`,
      sql`${areas.name} COLLATE natural_order NULLS LAST`,
      sql`${announcementPlaces.block} COLLATE natural_order NULLS FIRST`,
      announcementPlaces.id,
    );
  if (rows.length === 0) {
    return names;
  }
  const hasSeveralVillages = await inSeveralVillages(data);
  for (const { announcementId, block, kind, areaName, villageName } of rows) {
    // Nobody says the name of the one village they live in. A phase is always named.
    const area =
      areaName === null || (block !== null && kind === 'village' && !hasSeveralVillages)
        ? undefined
        : areaWords(areaName, villageName, hasSeveralVillages);
    const words = [area, block === null ? undefined : `Block ${block}`];
    const name = words.filter((word) => word !== undefined).join(', ');
    names.set(announcementId, [...(names.get(announcementId) ?? []), name]);
  }
  return names;
}

/** An HOA with lots in two villages can have two that are called Phase 1. */
async function inSeveralVillages(data: HoaData): Promise<boolean> {
  const [found] = await data.tx
    .select({
      villages: sql<number>`count(DISTINCT coalesce(${areas.parentId}, ${areas.id}))::int`,
    })
    .from(lots)
    .innerJoin(areas, eq(areas.id, lots.areaId))
    .where(and(data.owns(lots), isNotNull(lots.areaId)));
  return (found?.villages ?? 0) > 1;
}

function areaWords(name: string, villageName: string | null, hasSeveralVillages: boolean): string {
  return hasSeveralVillages && villageName !== null ? `${villageName}, ${name}` : name;
}

const sum = (numbers: readonly number[]): number => numbers.reduce((all, one) => all + one, 0);
