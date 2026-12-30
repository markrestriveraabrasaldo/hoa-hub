import { z } from 'zod';
import { idParamSchema, idSchema, nameSchema } from '../auth/auth-input.js';
import type { LineShape, PointShape, PolygonShape, Position, PositionsShape } from './geometry.js';
import { PLACE_TYPES } from './map.schema.js';

// A draft may be saved in any state (design Decision 4), such as a place with
// no name yet. These limits only keep one request to a sensible size. What a
// map must be before it is published is checked then.
const MAX_SHAPES = 500;
const MAX_POSITIONS = 500;
const MAX_STREET = 100;
const MAX_NAME = 200;
const MAX_NOTE = 2000;

const position: z.ZodType<Position> = z
  .tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])
  .readonly();

const point: z.ZodType<PointShape> = z.strictObject({
  type: z.literal('Point'),
  coordinates: position,
});

/** An outline with at least three corners that ends where it began. It may still cross itself. */
const outline = z
  .array(position)
  .min(4)
  .max(MAX_POSITIONS)
  .refine((ring) => {
    const [first, last] = [ring[0], ring.at(-1)];
    return first?.[0] === last?.[0] && first?.[1] === last?.[1];
  }, 'An outline ends where it began.');
const polygon: z.ZodType<PolygonShape> = z.strictObject({
  type: z.literal('Polygon'),
  coordinates: z.array(outline).length(1),
});

const line: z.ZodType<LineShape> = z.strictObject({
  type: z.literal('LineString'),
  coordinates: z.array(position).min(2).max(MAX_POSITIONS),
});

const key = z.uuid();
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${String(max)} characters.`)
    .nullable()
    .transform((text) => (text === '' ? null : text));

const lotShape = z.strictObject({
  key,
  /** Empty while the shape is not linked to a lot yet. */
  lotId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable(),
  street: optionalText(MAX_STREET),
  shape: z.union([point, polygon]),
});

const place = z
  .strictObject({
    key,
    type: z.enum(PLACE_TYPES),
    name: z
      .string()
      .trim()
      .max(MAX_NAME, `Use at most ${String(MAX_NAME)} characters.`),
    openingHours: optionalText(MAX_NAME),
    note: optionalText(MAX_NOTE),
    isMainGate: z.boolean(),
    photoKey: z.uuid().nullable(),
    shape: point,
  })
  .refine(({ isMainGate, type }) => !isMainGate || type === 'gate', {
    path: ['isMainGate'],
    message: 'Only a gate can be the main gate.',
  });

/** The four corners of a plan: top left, top right, bottom right, bottom left. */
const corners: z.ZodType<PositionsShape> = z.strictObject({
  type: z.literal('MultiPoint'),
  coordinates: z.array(position).length(4),
});

const plan = z.strictObject({
  fileKey: z.uuid(),
  corners,
  opacityPercent: z.number().int().min(0).max(100),
});
export type PlanInput = z.infer<typeof plan>;

const road = z.strictObject({ key, name: optionalText(MAX_STREET), shape: line });

/** What changed on the draft since the save it builds on. */
export const saveSchema = z
  .strictObject({
    /** Made up by the editor. Sending the same save again changes nothing. */
    saveId: z.uuid(),
    /** The revision the editor last got. */
    basedOn: z.uuid(),
    lots: z.array(lotShape).max(MAX_SHAPES),
    places: z.array(place).max(MAX_SHAPES),
    roads: z.array(road).max(MAX_SHAPES),
    /** The plan image under the map. Empty takes it off, and left out it stays as it is. */
    plan: plan.nullable().optional(),
    /** The keys of shapes that were taken off the map. */
    removed: z.array(key).max(MAX_SHAPES),
  })
  .refine(
    ({ lots, places, roads, removed }) => {
      const keys = [...[...lots, ...places, ...roads].map((shape) => shape.key), ...removed];
      return new Set(keys).size === keys.length;
    },
    { path: ['removed'], message: 'A shape is in one save once.' },
  )
  .refine(({ places }) => places.filter(({ isMainGate }) => isMainGate).length <= 1, {
    path: ['places'],
    message: 'A map has one main gate.',
  });
export type SaveInput = z.infer<typeof saveSchema>;

/** The lots of a split block, by name. */
export const blockLotsSchema = z.strictObject({
  names: z
    .array(nameSchema('Enter the name of the lot.'))
    .min(1)
    // As many as one split makes.
    .max(200)
    .refine((names) => new Set(names).size === names.length, 'Each lot is in a block once.'),
  /** The village or phase the new ones are in. Can be left out when the HOA has only one. */
  areaId: idSchema('Pick the village or phase this lot is in.').optional(),
});
export type BlockLotsInput = z.infer<typeof blockLotsSchema>;

export const fileParamSchema = z.object({ id: idParamSchema.shape.id, key: z.uuid() });
export type FileParam = z.infer<typeof fileParamSchema>;

/** A place on the published map, by its key. */
export const placeParamSchema = fileParamSchema;
export type PlaceParam = z.infer<typeof placeParamSchema>;

/** Which gate a route starts at, by its key. Left out, it is the main gate. */
export const routeFromSchema = z.strictObject({ from: z.uuid().optional() });
export type RouteFrom = z.infer<typeof routeFromSchema>;

/** A lot, where the HOA is in the address too. */
export const lotOfHoaParamSchema = idParamSchema.extend({ lotId: idParamSchema.shape.id });
export type LotOfHoaParam = z.infer<typeof lotOfHoaParamSchema>;

const basedOn = z.uuid();

export const publishSchema = z.strictObject({
  /** The revision of the draft that is on the screen. */
  basedOn,
  /** The editor was warned about shapes that are far from the rest, and wants them there. */
  isFarConfirmed: z.boolean(),
});
export type PublishInput = z.infer<typeof publishSchema>;

export const restoreSchema = z.strictObject({ basedOn });
export type RestoreInput = z.infer<typeof restoreSchema>;

export const versionParamSchema = z.object({
  id: idParamSchema.shape.id,
  number: z.coerce.number().int().positive().max(2_147_483_647),
});
export type VersionParam = z.infer<typeof versionParamSchema>;

/** Any text goes: whether it is a link that works is for the check to say. */
export const visitorLinkSchema = z.strictObject({ token: z.string().max(1000) });
export type VisitorLinkInput = z.infer<typeof visitorLinkSchema>;
