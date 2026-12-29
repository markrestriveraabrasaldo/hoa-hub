import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { accounts, hoas, lots } from '../auth/auth.schema.js';
import { createdAt, hoaRowSecurity, id, updatedAt } from '../database/columns.js';
import {
  isShape,
  type LineShape,
  type PointShape,
  type PolygonShape,
  type PositionsShape,
  shape,
} from './geometry.js';

/**
 * The add-map tables (design Decision 3). A map version is one HOA's whole map
 * at a point in time, so a member never sees half an edit and an admin can go
 * back. A draft may be saved in any state. What has to be right before it is
 * published is checked when it is published (Decision 4), not here.
 */

const hoaId = () =>
  bigint({ mode: 'number' })
    .notNull()
    .references(() => hoas.id);
const rowId = () => bigint({ mode: 'number' });
// The editor names a new shape itself, so saving it a second time changes
// nothing. Copies of the shape in other versions keep the key.
const shapeKey = () => uuid().notNull().defaultRandom();

export const MAP_VERSION_STATUSES = ['draft', 'published', 'superseded'] as const;
export type MapVersionStatus = (typeof MAP_VERSION_STATUSES)[number];

export const PLACE_TYPES = [
  'gate',
  'guardhouse',
  'clubhouse',
  'pool',
  'park',
  'court',
  'chapel',
  'playground',
  'parking',
  'other',
] as const;
export type PlaceType = (typeof PLACE_TYPES)[number];

export const MAP_FILE_KINDS = ['plan', 'photo'] as const;
export type MapFileKind = (typeof MAP_FILE_KINDS)[number];

/**
 * A stored picture: a subdivision plan or the photo of a place. Versions that
 * show the same picture share one row. Written down before the file is stored,
 * so no file is kept that nobody knows about.
 */
export const mapFiles = pgTable(
  'map_files',
  {
    id: id(),
    hoaId: hoaId(),
    /** Its name in the file storage. */
    key: uuid().notNull(),
    kind: text({ enum: MAP_FILE_KINDS }).notNull(),
    // Since when no version shows it, as the cleanup job last saw it. A new
    // file starts that way, until a draft that shows it is saved.
    unusedSince: timestamp({ withTimezone: true }).defaultNow(),
    // The file is being deleted, so no draft may take it any more.
    isGoing: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    check('map_files_kind_valid', sql`${table.kind} IN ('plan', 'photo')`),
    // Lets a map prove the file belongs to its own HOA.
    unique('map_files_key_hoa_id_unique').on(table.key, table.hoaId),
    index('map_files_hoa_id_index').on(table.hoaId),
    index('map_files_unused_since_index').on(table.unusedSince),
    hoaRowSecurity('map_files_hoa_scope', table.hoaId),
  ],
);

/** One HOA's map: its draft, the one members see, or one it had before. */
export const mapVersions = pgTable(
  'map_versions',
  {
    id: id(),
    // Opening the editor makes an empty draft, so it goes with an unused HOA. What
    // is drawn on a version has no cascade, and keeps its HOA from being deleted.
    hoaId: rowId()
      .notNull()
      .references(() => hoas.id, { onDelete: 'cascade' }),
    status: text({ enum: MAP_VERSION_STATUSES }).notNull(),
    // Given when it is published. A draft has none of these three.
    number: integer(),
    publishedByAccountId: rowId().references(() => accounts.id),
    publishedAt: timestamp({ withTimezone: true }),
    // A Product Owner edited or published it.
    editedBySupport: boolean().notNull().default(false),
    // The id of the last save. A save says which one it builds on, so an old
    // tab cannot save over newer work.
    revision: uuid().notNull().defaultRandom(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'map_versions_status_valid',
      sql`${table.status} IN ('draft', 'published', 'superseded')`,
    ),
    check('map_versions_number_positive', sql`${table.number} > 0`),
    check(
      'map_versions_published_is_complete',
      sql`num_nonnulls(${table.number}, ${table.publishedByAccountId}, ${table.publishedAt}) = CASE WHEN ${table.status} = 'draft' THEN 0 ELSE 3 END`,
    ),
    uniqueIndex('map_versions_one_draft')
      .on(table.hoaId)
      .where(sql`${table.status} = 'draft'`),
    uniqueIndex('map_versions_one_published')
      .on(table.hoaId)
      .where(sql`${table.status} = 'published'`),
    unique('map_versions_hoa_id_number_unique').on(table.hoaId, table.number),
    // Lets a shape prove its version belongs to its own HOA.
    unique('map_versions_id_hoa_id_unique').on(table.id, table.hoaId),
    index('map_versions_published_by_account_id_index').on(table.publishedByAccountId),
    hoaRowSecurity('map_versions_hoa_scope', table.hoaId),
  ],
);

/** A lot on one version of the map, as a traced shape or a pin. */
export const mapLots = pgTable(
  'map_lots',
  {
    id: id(),
    hoaId: hoaId(),
    versionId: rowId().notNull(),
    key: shapeKey(),
    // Empty while a new shape is not linked to a lot yet, and again when its
    // lot is removed from the lot list.
    lotId: rowId(),
    // The lot's name when it was linked. A shape with a name and no lot is one
    // whose lot was removed: it is flagged, and left out of the next publish.
    lotName: text(),
    shape: shape<PointShape | PolygonShape>().notNull(),
    street: text(),
  },
  (table) => [
    check('map_lots_shape_valid', isShape(table.shape, 'Point', 'Polygon')),
    check('map_lots_linked_has_name', sql`${table.lotId} IS NULL OR ${table.lotName} IS NOT NULL`),
    check('map_lots_street_length', sql`char_length(${table.street}) BETWEEN 1 AND 100`),
    foreignKey({
      name: 'map_lots_version_in_same_hoa',
      columns: [table.versionId, table.hoaId],
      foreignColumns: [mapVersions.id, mapVersions.hoaId],
    }),
    // The migration narrows this to `SET NULL (lot_id)`, which Drizzle cannot say.
    foreignKey({
      name: 'map_lots_lot_in_same_hoa',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }).onDelete('set null'),
    unique('map_lots_version_id_lot_id_unique').on(table.versionId, table.lotId),
    unique('map_lots_version_id_key_unique').on(table.versionId, table.key),
    index('map_lots_hoa_id_version_id_index').on(table.hoaId, table.versionId),
    index('map_lots_lot_id_index').on(table.lotId),
    index('map_lots_shape_index').using('gist', table.shape),
    hoaRowSecurity('map_lots_hoa_scope', table.hoaId),
  ],
);

/** A gate, a clubhouse or another shared place on one version of the map. */
export const mapPlaces = pgTable(
  'map_places',
  {
    id: id(),
    hoaId: hoaId(),
    versionId: rowId().notNull(),
    key: shapeKey(),
    type: text({ enum: PLACE_TYPES }).notNull(),
    name: text().notNull(),
    shape: shape<PointShape>().notNull(),
    photoKey: uuid(),
    openingHours: text(),
    note: text(),
    // Where a route starts when no gate is named.
    isMainGate: boolean().notNull().default(false),
  },
  (table) => [
    check(
      'map_places_type_valid',
      sql`${table.type} IN (${sql.raw(PLACE_TYPES.map((type) => `'${type}'`).join(', '))})`,
    ),
    check('map_places_shape_valid', isShape(table.shape, 'Point')),
    check('map_places_main_gate_is_gate', sql`NOT ${table.isMainGate} OR ${table.type} = 'gate'`),
    foreignKey({
      name: 'map_places_version_in_same_hoa',
      columns: [table.versionId, table.hoaId],
      foreignColumns: [mapVersions.id, mapVersions.hoaId],
    }),
    foreignKey({
      name: 'map_places_photo_in_same_hoa',
      columns: [table.photoKey, table.hoaId],
      foreignColumns: [mapFiles.key, mapFiles.hoaId],
    }),
    index('map_places_photo_key_index').on(table.photoKey),
    uniqueIndex('map_places_one_main_gate')
      .on(table.versionId)
      .where(sql`${table.isMainGate}`),
    index('map_places_hoa_id_version_id_index').on(table.hoaId, table.versionId),
    unique('map_places_version_id_key_unique').on(table.versionId, table.key),
    index('map_places_shape_index').using('gist', table.shape),
    hoaRowSecurity('map_places_hoa_scope', table.hoaId),
  ],
);

/** A road inside the subdivision, on one version of the map. */
export const mapRoads = pgTable(
  'map_roads',
  {
    id: id(),
    hoaId: hoaId(),
    versionId: rowId().notNull(),
    key: shapeKey(),
    name: text(),
    shape: shape<LineShape>().notNull(),
  },
  (table) => [
    check('map_roads_shape_valid', isShape(table.shape, 'LineString')),
    check('map_roads_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 100`),
    foreignKey({
      name: 'map_roads_version_in_same_hoa',
      columns: [table.versionId, table.hoaId],
      foreignColumns: [mapVersions.id, mapVersions.hoaId],
    }),
    index('map_roads_hoa_id_version_id_index').on(table.hoaId, table.versionId),
    unique('map_roads_version_id_key_unique').on(table.versionId, table.key),
    index('map_roads_shape_index').using('gist', table.shape),
    hoaRowSecurity('map_roads_hoa_scope', table.hoaId),
  ],
);

/** The subdivision plan under one version of the map, for tracing. */
export const planImages = pgTable(
  'plan_images',
  {
    id: id(),
    hoaId: hoaId(),
    versionId: rowId().notNull(),
    fileKey: uuid().notNull(),
    // Where its corners lie: top left, top right, bottom right, bottom left.
    corners: shape<PositionsShape>().notNull(),
    // From 0, which cannot be seen, to 100, which hides the streets.
    opacityPercent: integer().notNull(),
  },
  (table) => [
    check(
      'plan_images_corners_valid',
      sql`${isShape(table.corners, 'MultiPoint')} AND ST_NumGeometries(${table.corners}) = 4`,
    ),
    check('plan_images_opacity_percent_valid', sql`${table.opacityPercent} BETWEEN 0 AND 100`),
    foreignKey({
      name: 'plan_images_version_in_same_hoa',
      columns: [table.versionId, table.hoaId],
      foreignColumns: [mapVersions.id, mapVersions.hoaId],
    }),
    foreignKey({
      name: 'plan_images_file_in_same_hoa',
      columns: [table.fileKey, table.hoaId],
      foreignColumns: [mapFiles.key, mapFiles.hoaId],
    }),
    index('plan_images_file_key_index').on(table.fileKey),
    unique('plan_images_version_id_unique').on(table.versionId),
    index('plan_images_hoa_id_index').on(table.hoaId),
    index('plan_images_corners_index').using('gist', table.corners),
    hoaRowSecurity('plan_images_hoa_scope', table.hoaId),
  ],
);

/** Who is editing an HOA's draft, and when they last did something (Decision 10). */
export const mapEditLocks = pgTable(
  'map_edit_locks',
  {
    id: id(),
    // Opening the editor makes one, so it must not keep an unused HOA from being deleted.
    hoaId: rowId()
      .notNull()
      .references(() => hoas.id, { onDelete: 'cascade' }),
    accountId: rowId()
      .notNull()
      .references(() => accounts.id),
    lastActiveAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // Whether this editor saved anything yet, so support's edits are recorded once each time.
    hasEdits: boolean().notNull().default(false),
  },
  (table) => [
    unique('map_edit_locks_hoa_id_unique').on(table.hoaId),
    index('map_edit_locks_account_id_index').on(table.accountId),
    hoaRowSecurity('map_edit_locks_hoa_scope', table.hoaId),
  ],
);

/**
 * One row for each time the visitor view was asked for in the last minute, to
 * refuse more than 30 for one link or from one network address (Decision 9).
 * It holds hashes, never the token or the address, and rows older than a
 * minute are deleted.
 */
export const mapVisitorRequests = pgTable(
  'map_visitor_requests',
  {
    id: id(),
    tokenHash: text().notNull(),
    networkHash: text().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('map_visitor_requests_token_hash_index').on(table.tokenHash),
    index('map_visitor_requests_network_hash_index').on(table.networkHash),
    index('map_visitor_requests_created_at_index').on(table.createdAt),
  ],
);
