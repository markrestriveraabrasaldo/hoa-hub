import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { hasFeature } from '../auth/hoa-features.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import { FileStorage } from '../files/file-storage.js';
import { type DraftLot, type DraftRoad, readShapes } from './draft.js';
import type { LineShape, PointShape } from './geometry.js';
import type { VisitorPass } from './map-visitor-access.js';
import { mapPlaces, mapVersions, type PlaceType } from './map.schema.js';
import { RoadNetwork } from './road-network.js';

/** How many HOAs' maps are kept in memory. The one that was read longest ago goes first. */
const KEPT_MAPS = 50;

/** All that a member may know of a lot: where it is, its number and its street. */
export interface PublishedLot {
  readonly key: string;
  readonly name: string;
  readonly street: string | null;
  readonly shape: DraftLot['shape'];
}

export interface PublishedPlace {
  readonly key: string;
  readonly type: PlaceType;
  readonly name: string;
  readonly openingHours: string | null;
  readonly note: string | null;
  readonly hasPhoto: boolean;
  readonly shape: PointShape;
}

export interface PublishedMapView {
  /** Nothing until the HOA publishes its first map. */
  readonly map: {
    readonly version: number | null;
    readonly lots: readonly PublishedLot[];
    readonly places: readonly PublishedPlace[];
    readonly roads: readonly DraftRoad[];
  } | null;
  /** The key of the caller's own lot. Nothing for someone without a lot, or when it is not on the map. */
  readonly homeKey: string | null;
}

/** The way from a gate to a lot. It says nothing about who lives there. */
export interface LotRoute {
  /** Nothing when the map has no gate. */
  readonly gate: { readonly key: string; readonly name: string } | null;
  /** `straight` when no road leads there: the line then only shows the direction. */
  readonly kind: 'along_roads' | 'straight' | 'no_gate';
  readonly line: LineShape | null;
}

/** All that a visitor gets: one gate, one lot and the way between them (design Decision 9). */
export interface VisitorMap {
  /** Nothing when the gate of the pass is not on the map. */
  readonly gate: Pick<Gate, 'name' | 'shape'> | null;
  readonly lot: Pick<PublishedLot, 'name' | 'shape'>;
  readonly route: Pick<LotRoute, 'kind' | 'line'>;
}

interface Version {
  readonly id: number;
  readonly number: number | null;
  /** Unique to a published version, like its id, and never given out twice. */
  readonly revision: string;
}

interface Gate {
  readonly key: string;
  readonly name: string;
  readonly isMainGate: boolean;
  readonly shape: PointShape;
}

interface Drawing {
  readonly revision: string;
  readonly gates: readonly Gate[];
  /** Worked out when the first route is asked for. */
  network?: RoadNetwork;
  readonly lots: readonly DraftLot[];
  readonly places: readonly PublishedPlace[];
  readonly roads: readonly DraftRoad[];
}

/**
 * The map an HOA's own people see (design Decision 6). It never says who lives
 * where, how many, or what a lot owes. To anyone without an active place in
 * the HOA, the map does not exist.
 */
@Injectable()
export class PublishedMapService {
  /** What is drawn on the published map of each HOA. A published version does not change, so it is read once. */
  private readonly drawings = new Map<number, Drawing>();

  constructor(
    private readonly scope: HoaScope,
    private readonly files: FileStorage,
  ) {}

  view(caller: Caller, hoaId: number): Promise<PublishedMapView> {
    return this.runForOwnPeople(caller, hoaId, async (data) => {
      const version = await findPublished(data);
      if (version === undefined) {
        return { map: null, homeKey: null };
      }
      const drawing = await this.drawingOf(data, version);
      const names = await lotNames(data);
      const homeLotId = caller.membership?.lotId ?? null;
      const home =
        homeLotId === null ? undefined : drawing.lots.find(({ lotId }) => lotId === homeLotId);
      return {
        map: {
          version: version.number,
          lots: drawing.lots.map(({ key, lotId, lotName, street, shape }) => ({
            key,
            // Lots can be renamed after the map was published. One that was removed keeps its last name.
            name: (lotId === null ? undefined : names.get(lotId)) ?? lotName ?? '',
            street,
            shape,
          })),
          places: drawing.places,
          roads: drawing.roads,
        },
        homeKey: home?.key ?? null,
      };
    });
  }

  /** A link that opens the photo of a place on the published map, for a minute. */
  async linkToPhoto(caller: Caller, hoaId: number, placeKey: string): Promise<{ url: string }> {
    const photoKey = await this.runForOwnPeople(caller, hoaId, async (data) => {
      const [place] = await data.tx
        .select({ photoKey: mapPlaces.photoKey })
        .from(mapPlaces)
        .innerJoin(mapVersions, eq(mapVersions.id, mapPlaces.versionId))
        .where(
          data.owns(mapPlaces, eq(mapPlaces.key, placeKey), eq(mapVersions.status, 'published')),
        );
      return place?.photoKey ?? null;
    });
    if (photoKey === null) {
      throw new NotFoundError();
    }
    return { url: await this.files.linkTo(photoKey) };
  }

  /** The way to a lot on the published map, from this gate or else the main one (design Decision 8). */
  routeTo(caller: Caller, hoaId: number, lotKey: string, gateKey?: string): Promise<LotRoute> {
    return this.runForOwnPeople(caller, hoaId, async (data) => {
      const version = await findPublished(data);
      const drawing = version === undefined ? undefined : await this.drawingOf(data, version);
      const lot = drawing?.lots.find(({ key }) => key === lotKey);
      if (drawing === undefined || lot === undefined) {
        throw new NotFoundError();
      }
      return wayTo(drawing, gateOf(drawing.gates, gateKey), lot);
    });
  }

  /** What the visitor of this pass may see, or nothing when the lot is not on the published map. */
  viewForVisitor({
    hoaId,
    lotId,
    gateNames,
  }: Omit<VisitorPass, 'expiresAt'>): Promise<VisitorMap | null> {
    return this.scope.run(hoaId, async (data) => {
      if (!(await hasFeature(data, 'map'))) {
        return null;
      }
      const version = await findPublished(data);
      const drawing = version === undefined ? undefined : await this.drawingOf(data, version);
      const drawn = drawing?.lots.find((lot) => lot.lotId === lotId);
      const lot = await data.find(lots, lotId);
      if (drawing === undefined || drawn === undefined || lot === undefined) {
        return null;
      }
      // Another gate would send the visitor to a guard who does not expect them.
      const names = new Set(gateNames.map(sameName));
      const gate = gateOf(
        drawing.gates.filter(({ name }) => names.has(sameName(name))),
        undefined,
      );
      const { kind, line } = wayTo(drawing, gate, drawn);
      return {
        gate: gate === undefined ? null : { name: gate.name, shape: gate.shape },
        lot: { name: lot.name, shape: drawn.shape },
        route: { kind, line },
      };
    });
  }

  private runForOwnPeople<T>(
    caller: Caller,
    hoaId: number,
    work: (data: HoaData) => Promise<T>,
  ): Promise<T> {
    return caller.membership?.hoaId === hoaId
      ? this.scope.run(hoaId, work)
      : Promise.reject(new NotFoundError());
  }

  private async drawingOf(data: HoaData, version: Version): Promise<Drawing> {
    const { hoaId } = data;
    const kept = this.drawings.get(hoaId);
    const drawing = kept?.revision === version.revision ? kept : await readDrawing(data, version);
    // Put back at the end, so that the first one is the one read longest ago.
    this.drawings.delete(hoaId);
    this.drawings.set(hoaId, drawing);
    for (const oldest of this.drawings.keys()) {
      if (this.drawings.size <= KEPT_MAPS) {
        break;
      }
      this.drawings.delete(oldest);
    }
    return drawing;
  }
}

function wayTo(drawing: Drawing, gate: Gate | undefined, lot: DraftLot): LotRoute {
  if (gate === undefined) {
    return { gate: null, kind: 'no_gate', line: null };
  }
  const network = (drawing.network ??= new RoadNetwork(drawing.roads.map(({ shape }) => shape)));
  const route = network.route(gate.shape, lot.shape);
  return {
    gate: { key: gate.key, name: gate.name },
    kind: route === null ? 'straight' : 'along_roads',
    line: route ?? network.straight(gate.shape, lot.shape),
  };
}

/** Gates are linked to the map by name, in which capitals and spaces do not count. */
function sameName(name: string): string {
  return name.trim().replaceAll(/\s+/g, ' ').toLowerCase();
}

/** The gate that was asked for. Else the main one, or the first when none is marked as main. */
function gateOf(gates: readonly Gate[], key: string | undefined): Gate | undefined {
  if (key === undefined) {
    return gates.find(({ isMainGate }) => isMainGate) ?? gates[0];
  }
  const asked = gates.find((gate) => gate.key === key);
  if (asked === undefined) {
    throw new NotFoundError();
  }
  return asked;
}

async function findPublished(data: HoaData): Promise<Version | undefined> {
  const [version] = await data.tx
    .select({ id: mapVersions.id, number: mapVersions.number, revision: mapVersions.revision })
    .from(mapVersions)
    .where(data.owns(mapVersions, eq(mapVersions.status, 'published')));
  return version;
}

async function readDrawing(data: HoaData, { id, revision }: Version): Promise<Drawing> {
  // The plan stays out. Owners' names may be written on it.
  const { lots: drawnLots, places, roads } = await readShapes(data, id);
  return {
    revision,
    gates: places
      .filter(({ type }) => type === 'gate')
      .map(({ key, name, isMainGate, shape }) => ({ key, name, isMainGate, shape })),
    lots: drawnLots,
    places: places.map(({ key, type, name, openingHours, note, photoKey, shape }) => ({
      key,
      type,
      name,
      openingHours,
      note,
      hasPhoto: photoKey !== null,
      shape,
    })),
    roads,
  };
}

async function lotNames(data: HoaData): Promise<ReadonlyMap<number, string>> {
  const rows = await data.tx
    .select({ id: lots.id, name: lots.name })
    .from(lots)
    .where(data.owns(lots))
    .orderBy(asc(lots.id));
  return new Map(rows.map(({ id, name }) => [id, name]));
}
