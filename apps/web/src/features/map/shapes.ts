import { z } from 'zod';
import type { LineShape, PointShape, PolygonShape } from './map-style.ts';

export const position = z.tuple([z.number(), z.number()]);
export const pointShape: z.ZodType<PointShape> = z.object({
  type: z.literal('Point'),
  coordinates: position,
});
const polygonShape: z.ZodType<PolygonShape> = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(position)),
});
export const lineShape: z.ZodType<LineShape> = z.object({
  type: z.literal('LineString'),
  coordinates: z.array(position),
});
/** A lot is a traced shape, or a pin until someone traces it. */
export const lotShape = z.union([pointShape, polygonShape]);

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

export const PLACE_NAMES: Readonly<Record<PlaceType, string>> = {
  gate: 'Gate',
  guardhouse: 'Guardhouse',
  clubhouse: 'Clubhouse',
  pool: 'Pool',
  park: 'Park',
  court: 'Court',
  chapel: 'Chapel',
  playground: 'Playground',
  parking: 'Parking',
  other: 'Other',
};
