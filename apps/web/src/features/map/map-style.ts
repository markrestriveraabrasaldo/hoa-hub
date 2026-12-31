import type {
  ExpressionSpecification,
  LayerSpecification,
  StyleSpecification,
  SymbolLayerSpecification,
} from 'maplibre-gl';
import type { StreetTiles } from './base-map.ts';
import { DUES_WORDS, type DuesOfLots } from './dues.ts';
import { labelLots } from './lot-labels.ts';
import type { PlaceType } from './shapes.ts';

/** From here on, blocks show their names (add-map, viewing). */
export const LABELS_FROM_ZOOM = 17;

/** From here on, the numbers of narrow lots fit, so that all of them appear together. */
export const NUMBERS_FROM_ZOOM = 17.75;

/** The source that draws the streets. An error that names it means the street map is unavailable. */
export const STREETS = 'streets';

export type Position = [longitude: number, latitude: number];

export interface PointShape {
  type: 'Point';
  coordinates: Position;
}

export interface PolygonShape {
  type: 'Polygon';
  coordinates: Position[][];
}

export interface LineShape {
  type: 'LineString';
  coordinates: Position[];
}

export type Shape = PointShape | PolygonShape | LineShape;

/** Every corner or point of a shape. */
export function positionsOf(shape: Shape): readonly Position[] {
  switch (shape.type) {
    case 'Point':
      return [shape.coordinates];
    case 'LineString':
      return shape.coordinates;
    case 'Polygon':
    default:
      return shape.coordinates.flat();
  }
}

export type ShapeId = number | string;

/** Why a shape stands out: in the editor, or as the home of the person who looks. */
export type Mark = 'selected' | 'problem' | 'home';

export interface MapLot {
  readonly id: ShapeId;
  readonly name: string;
  readonly shape: PolygonShape | PointShape;
  readonly mark?: Mark | undefined;
}

export interface MapPlace {
  readonly id: ShapeId;
  readonly name: string;
  /** Given, the place has the icon of its type. */
  readonly type?: PlaceType;
  readonly shape: PointShape;
  readonly mark?: Mark | undefined;
}

export interface MapRoad {
  readonly id: ShapeId;
  /** Drawn along the road. */
  readonly name?: string | null;
  readonly shape: LineShape;
}

/** What an HOA has drawn on its map. */
export interface HoaShapes {
  readonly lots: readonly MapLot[];
  readonly places: readonly MapPlace[];
  readonly roads: readonly MapRoad[];
}

/** The design tokens the map is drawn with. WebGL cannot read CSS, so they are read for it. */
const TOKENS = {
  ground: '--color-side',
  paper: '--color-surface',
  ink: '--color-ink',
  muted: '--color-muted',
  brand: '--color-brand',
  outline: '--color-control-border',
  place: '--color-tint',
  street: '--color-bg',
  building: '--color-tab-idle',
  problem: '--color-status-overdue',
  paidUp: '--color-map-paid',
  due: '--color-map-due',
  partlyPaid: '--color-map-partial',
  overdue: '--color-map-overdue',
  noBills: '--color-map-none',
  dots: '--color-map-partial-dots',
  stripes: '--color-map-overdue-stripes',
} as const;

export type MapColors = Readonly<Record<keyof typeof TOKENS, string>>;

export function readMapColors(element: Element): MapColors {
  const computed = getComputedStyle(element);
  const read = (token: string) => computed.getPropertyValue(token).trim();
  return {
    ground: read(TOKENS.ground),
    paper: read(TOKENS.paper),
    ink: read(TOKENS.ink),
    muted: read(TOKENS.muted),
    brand: read(TOKENS.brand),
    outline: read(TOKENS.outline),
    place: read(TOKENS.place),
    street: read(TOKENS.street),
    building: read(TOKENS.building),
    problem: read(TOKENS.problem),
    paidUp: read(TOKENS.paidUp),
    due: read(TOKENS.due),
    partlyPaid: read(TOKENS.partlyPaid),
    overdue: read(TOKENS.overdue),
    noBills: read(TOKENS.noBills),
    dots: read(TOKENS.dots),
    stripes: read(TOKENS.stripes),
  };
}

const BOLD = ['Archivo ExtraBold', 'Archivo'];
const REGULAR = ['Archivo SemiBold', 'Archivo'];

/** The way to one lot. */
export interface ShownRoute {
  readonly to: ShapeId;
  /** The gate it starts at. */
  readonly from: ShapeId | null;
  readonly line: LineShape | null;
  /** Otherwise it is a straight line that only shows the direction. */
  readonly isAlongRoads: boolean;
}

/** What is on the map besides the HOA's own shapes. */
interface AlsoShown {
  readonly streets?: StreetTiles | undefined;
  /** The lot that is open beside the map. */
  readonly chosen?: ShapeId | null;
  /** Colors each lot by its dues. A lot without one keeps the plain color. */
  readonly dues?: DuesOfLots | undefined;
  readonly route?: ShownRoute | undefined;
}

/**
 * The hoa-hub map style (design Decision 2). Quiet streets under the HOA's own
 * roads, lots and places. Without `streets` it is a plain background, and the
 * HOA's own layers still draw, because they come from our backend.
 *
 * It names no `glyphs`, so text is drawn with the app's own fonts. Labels then
 * keep working when the street map does not.
 */
export function hoaMapStyle(
  colors: MapColors,
  shapes: HoaShapes,
  { streets, chosen = null, dues, route }: AlsoShown = {},
): StyleSpecification {
  const data = shapeData(shapes, dues);
  return {
    version: 8,
    sources: {
      ...(streets === undefined ? {} : { [STREETS]: { ...streets } }),
      roads: { type: 'geojson', data: data.roads },
      lots: { type: 'geojson', data: data.lots },
      blocks: { type: 'geojson', data: data.blocks },
      places: { type: 'geojson', data: data.places },
      route: { type: 'geojson', data: routeData(route) },
    },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': colors.ground } },
      ...(streets === undefined ? [] : streetLayers(colors)),
      ...roadLayers(colors),
      ...lotLayers(colors, chosen, route?.to),
      ...(streets === undefined ? [] : streetNameLayers(colors, shapes.roads)),
      ...roadNameLayers(colors),
      ...blockLayers(colors),
      ...lotNameLayers(colors, route?.to),
      ...routeLayers(colors),
      ...placeLayers(colors),
    ],
  };
}

/** What the HOA drew, as the data of the style's own sources. */
export function shapeData({ lots, places, roads }: HoaShapes, dues?: DuesOfLots) {
  const { lotLabels, blockLabels, blockEndLabels } = labelLots(lots);
  return {
    roads: collection(roads, ({ name }) => ({ name: name?.trim() ?? '' })),
    lots: collection(lots, ({ id, name, mark = '' }) => {
      const status = dues?.get(id);
      return {
        label: lotLabels.get(id) ?? name,
        mark,
        dues: status ?? '',
        duesWord: status === undefined ? '' : DUES_WORDS[status],
      };
    }),
    blocks: collection(
      [
        ...blockLabels.map((label) => ({ ...label, anchor: 'center', order: 0 })),
        ...blockEndLabels,
      ],
      ({ name, anchor, order }) => ({ name, anchor, order }),
    ),
    places: collection(places, ({ name, mark = '', type = '' }) => ({ name, mark, type })),
  };
}

function routeData(route: ShownRoute | undefined) {
  return collection(
    route === undefined || route.line === null
      ? []
      : [{ id: 'route', shape: route.line, isAlongRoads: route.isAlongRoads }],
    ({ isAlongRoads }) => ({ kind: isAlongRoads ? 'along_roads' : 'straight' }),
  );
}

function collection<T extends { readonly id: ShapeId; readonly shape: Shape }>(
  items: readonly T[],
  properties: (item: T) => Record<string, string | number>,
) {
  return {
    type: 'FeatureCollection' as const,
    features: items.map((item) => ({
      type: 'Feature' as const,
      id: item.id,
      geometry: item.shape,
      // Only a number survives as the id of a drawn feature, so it is a property too.
      properties: { ...properties(item), id: item.id },
    })),
  };
}

/** Grows from one width to the other as the map comes closer. */
function widthByZoom(
  from: { readonly zoom: number; readonly width: number },
  to: { readonly zoom: number; readonly width: number },
): ExpressionSpecification {
  return ['interpolate', ['exponential', 2], ['zoom'], from.zoom, from.width, to.zoom, to.width];
}

/** About as wide as a street really is, once it is close. */
const STREET_WIDTH = widthByZoom({ zoom: 13, width: 1 }, { zoom: 20, width: 48 });

/** The street map, in the muted colors of the ground, so that the HOA stands out. */
function streetLayers(colors: MapColors): LayerSpecification[] {
  return [
    {
      id: 'street-parks',
      type: 'fill',
      source: STREETS,
      'source-layer': 'park',
      paint: { 'fill-color': colors.place, 'fill-opacity': 0.5 },
    },
    {
      id: 'street-water',
      type: 'fill',
      source: STREETS,
      'source-layer': 'water',
      paint: { 'fill-color': colors.outline, 'fill-opacity': 0.25 },
    },
    {
      id: 'street-buildings',
      type: 'fill',
      source: STREETS,
      'source-layer': 'building',
      minzoom: 15,
      paint: { 'fill-color': colors.building },
    },
    {
      id: 'street-lines',
      type: 'line',
      source: STREETS,
      'source-layer': 'transportation',
      filter: ['!', ['in', ['get', 'class'], ['literal', ['rail', 'transit', 'ferry']]]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colors.street, 'line-width': STREET_WIDTH },
    },
  ];
}

/**
 * Street names go over the HOA's roads, which often lie on the same streets.
 * They go under the lot numbers: where there is no room for both, a name on a
 * higher layer stays. A street name has more places to go, so close by it is
 * tried more often along its street, but not so often that it is seen twice in a row.
 */
function streetNameLayers(colors: MapColors, roads: readonly MapRoad[]): LayerSpecification[] {
  return [
    {
      id: 'street-names',
      type: 'symbol',
      source: STREETS,
      'source-layer': 'transportation_name',
      minzoom: STREET_NAMES_FROM_ZOOM,
      filter: notNamedByHoa(roads),
      layout: { ...ALONG_THE_STREET, 'text-field': STREET_NAME },
      paint: streetNamePaint(colors),
    },
  ];
}

/** The names that the HOA gave its own roads, which look the same and come first. */
function roadNameLayers(colors: MapColors): LayerSpecification[] {
  return [
    {
      id: 'road-names',
      type: 'symbol',
      source: 'roads',
      minzoom: STREET_NAMES_FROM_ZOOM,
      layout: { ...ALONG_THE_STREET, 'text-field': ['get', 'name'] },
      paint: streetNamePaint(colors),
    },
  ];
}

const STREET_NAMES_FROM_ZOOM = 14;

/** The name of a street on the street map. */
const STREET_NAME: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:latin'],
  ['get', 'name'],
  '',
];

const ALONG_THE_STREET = {
  'symbol-placement': 'line',
  'text-font': REGULAR,
  'text-size': 11,
  'text-padding': 0,
  'symbol-spacing': ['step', ['zoom'], 250, LABELS_FROM_ZOOM, 180],
} satisfies SymbolLayerSpecification['layout'];

function streetNamePaint(colors: MapColors) {
  return {
    'text-color': colors.muted,
    'text-halo-color': colors.ground,
    'text-halo-width': 1.5,
  };
}

/** Leaves out the streets whose name is on one of the HOA's own roads, or it would show twice. */
export function notNamedByHoa(roads: readonly MapRoad[]): ExpressionSpecification {
  const names = new Set(roads.map(({ name }) => name?.trim().toLowerCase() ?? ''));
  return ['!', ['in', ['downcase', STREET_NAME], ['literal', [...names]]]];
}

const IS_SHAPE: ExpressionSpecification = ['==', ['geometry-type'], 'Polygon'];
const IS_PIN: ExpressionSpecification = ['==', ['geometry-type'], 'Point'];

function roadLayers(colors: MapColors): LayerSpecification[] {
  return [
    {
      id: 'roads',
      type: 'line',
      source: 'roads',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colors.paper, 'line-width': STREET_WIDTH },
    },
  ];
}

const PIN_WIDTH = widthByZoom({ zoom: 14, width: 3 }, { zoom: 20, width: 16 });

/** The lot that is open beside the map, and no other. */
export function onlyChosen(id: ShapeId | null): ExpressionSpecification {
  return ['==', ['get', 'id'], id ?? ''];
}

const IS_OVERDUE: ExpressionSpecification = ['==', ['get', 'dues'], 'overdue'];

/** The images that `addDuesPatterns` puts on the map. */
export const DUES_PATTERNS = { partly_paid: 'dues-dots', overdue: 'dues-stripes' } as const;

/** A lot's color by its dues, or this one outside the dues view. */
function byDues(
  colors: MapColors,
  otherwise: ExpressionSpecification,
  overdue = colors.overdue,
): ExpressionSpecification {
  return [
    'match',
    ['get', 'dues'],
    'paid_up',
    colors.paidUp,
    'due',
    colors.due,
    'partly_paid',
    colors.partlyPaid,
    'overdue',
    overdue,
    'no_bills',
    colors.noBills,
    otherwise,
  ];
}

/** One's own home, or the lot that a route leads to. */
function isHomeOr(goal: ShapeId | undefined): ExpressionSpecification {
  return ['any', ['==', ['get', 'mark'], 'home'], onlyChosen(goal ?? null)];
}

function lotLayers(
  colors: MapColors,
  chosen: ShapeId | null,
  goal: ShapeId | undefined,
): LayerSpecification[] {
  const isHome = isHomeOr(goal);
  const fill = byDues(colors, ['case', isHome, colors.brand, colors.paper]);
  const outline: ExpressionSpecification = [
    'match',
    ['get', 'mark'],
    'problem',
    colors.problem,
    ['selected', 'home'],
    colors.brand,
    colors.outline,
  ];
  const width: ExpressionSpecification = ['match', ['get', 'mark'], '', 1, 3];
  return [
    {
      id: 'lot-shapes',
      type: 'fill',
      source: 'lots',
      filter: IS_SHAPE,
      paint: { 'fill-color': fill },
    },
    {
      // Color alone does not tell the lots that are late apart (UI rule 7).
      id: 'lot-patterns',
      type: 'fill',
      source: 'lots',
      filter: ['all', IS_SHAPE, ['in', ['get', 'dues'], ['literal', Object.keys(DUES_PATTERNS)]]],
      paint: {
        'fill-pattern': [
          'match',
          ['get', 'dues'],
          'overdue',
          DUES_PATTERNS.overdue,
          DUES_PATTERNS.partly_paid,
        ],
      },
    },
    {
      id: 'lot-outlines',
      type: 'line',
      source: 'lots',
      filter: IS_SHAPE,
      paint: { 'line-color': outline, 'line-width': width },
    },
    {
      id: 'lot-pins',
      type: 'circle',
      source: 'lots',
      filter: IS_PIN,
      paint: {
        'circle-color': fill,
        'circle-radius': PIN_WIDTH,
        'circle-stroke-color': outline,
        'circle-stroke-width': width,
      },
    },
    {
      id: 'lot-chosen',
      type: 'line',
      source: 'lots',
      filter: onlyChosen(chosen),
      paint: { 'line-color': colors.brand, 'line-width': 4 },
    },
    {
      // A pin has no room for a pattern, so its status is a word over it.
      id: 'lot-pin-dues',
      type: 'symbol',
      source: 'lots',
      minzoom: LABELS_FROM_ZOOM,
      filter: IS_PIN,
      layout: {
        'text-field': ['get', 'duesWord'],
        'text-font': BOLD,
        'text-size': 11,
        'text-anchor': 'bottom',
        'text-offset': [0, -1],
      },
      paint: { 'text-color': colors.ink, 'text-halo-color': colors.paper, 'text-halo-width': 1 },
    },
  ];
}

/** Over the street and block names, so that no name hides a lot number. */
function lotNameLayers(colors: MapColors, goal: ShapeId | undefined): LayerSpecification[] {
  const isHome = isHomeOr(goal);
  const homeShape: ExpressionSpecification = ['all', isHome, IS_SHAPE];
  return [
    {
      id: 'lot-names',
      type: 'symbol',
      source: 'lots',
      minzoom: NUMBERS_FROM_ZOOM,
      layout: {
        'text-field': ['get', 'label'],
        // One's own number stays when there is no room for all.
        'symbol-sort-key': ['case', isHome, 0, 1],
        'text-font': REGULAR,
        // Small at first, so that the numbers of narrow lots fit.
        'text-size': ['interpolate', ['linear'], ['zoom'], NUMBERS_FROM_ZOOM, 9, 20, 14],
        'text-padding': 0,
        'text-line-height': 1,
        'text-max-width': 6,
        // On the lot, or under its pin.
        'text-anchor': ['case', IS_PIN, 'top', 'center'],
        'text-offset': ['case', IS_PIN, ['literal', [0, 1]], ['literal', [0, 0]]],
      },
      paint: {
        // The number of a pin is under it, not on it.
        'text-color': [
          'case',
          ['any', homeShape, ['all', IS_OVERDUE, IS_SHAPE]],
          colors.paper,
          colors.ink,
        ],
        // The number stays readable over a pattern.
        'text-halo-color': [
          'case',
          IS_PIN,
          colors.paper,
          byDues(colors, ['case', isHome, colors.brand, colors.paper], colors.stripes),
        ],
        'text-halo-width': ['match', ['get', 'dues'], ['partly_paid', 'overdue'], 2, 1],
      },
    },
  ];
}

/**
 * From far a block's name is in the middle of the block. Once the lot numbers
 * show, it moves to the ends, and hides where there is no room for it.
 */
function blockLayers(colors: MapColors): LayerSpecification[] {
  const isMiddle: ExpressionSpecification = ['==', ['get', 'anchor'], 'center'];
  const paint = {
    'text-color': colors.brand,
    'text-halo-color': colors.paper,
    'text-halo-width': 2,
  };
  return [
    {
      id: 'block-names',
      type: 'symbol',
      source: 'blocks',
      minzoom: LABELS_FROM_ZOOM,
      maxzoom: NUMBERS_FROM_ZOOM,
      filter: isMiddle,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': BOLD,
        'text-size': 12,
        'text-padding': 0,
      },
      paint,
    },
    {
      id: 'block-end-names',
      type: 'symbol',
      source: 'blocks',
      minzoom: NUMBERS_FROM_ZOOM,
      filter: ['!', isMiddle],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': BOLD,
        'text-size': 11,
        'text-padding': 1,
        'symbol-sort-key': ['get', 'order'],
        'text-anchor': ['get', 'anchor'],
        'text-offset': [
          'match',
          ['get', 'anchor'],
          'bottom',
          ['literal', [0, -0.1]],
          'top',
          ['literal', [0, 0.1]],
          'left',
          ['literal', [0.3, 0]],
          ['literal', [-0.3, 0]],
        ],
      },
      paint,
    },
  ];
}

/** The image that `addRouteArrow` puts on the map. It points east. */
export const ROUTE_ARROW = 'route-arrow';

/** Over the lots and their numbers, because a straight line crosses them. */
function routeLayers(colors: MapColors): LayerSpecification[] {
  const isAlongRoads: ExpressionSpecification = ['==', ['get', 'kind'], 'along_roads'];
  return [
    {
      id: 'route-edge',
      type: 'line',
      source: 'route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colors.paper, 'line-width': 9 },
    },
    {
      id: 'route-dots',
      type: 'line',
      source: 'route',
      filter: isAlongRoads,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colors.brand, 'line-width': 5, 'line-dasharray': [0, 1.8] },
    },
    {
      id: 'route-dashes',
      type: 'line',
      source: 'route',
      filter: ['!', isAlongRoads],
      paint: { 'line-color': colors.brand, 'line-width': 4, 'line-dasharray': [3, 2] },
    },
    {
      id: 'route-arrow',
      type: 'symbol',
      source: 'route',
      filter: ['!', isAlongRoads],
      layout: {
        'symbol-placement': 'line-center',
        'icon-image': ROUTE_ARROW,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    },
  ];
}

function placeLayers(colors: MapColors): LayerSpecification[] {
  return [
    {
      id: 'place-pins',
      type: 'circle',
      source: 'places',
      paint: {
        'circle-color': colors.place,
        'circle-radius': 9,
        'circle-stroke-color': ['match', ['get', 'mark'], 'problem', colors.problem, colors.brand],
        'circle-stroke-width': ['match', ['get', 'mark'], 'problem', 4, 2],
      },
    },
    {
      id: 'place-names',
      type: 'symbol',
      source: 'places',
      minzoom: 15,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': BOLD,
        'text-size': 12,
        'text-anchor': 'top',
        // An icon is larger than a pin.
        'text-offset': [
          'case',
          ['==', ['get', 'type'], ''],
          ['literal', [0, 1]],
          ['literal', [0, 1.6]],
        ],
      },
      paint: {
        'text-color': colors.brand,
        'text-halo-color': colors.ground,
        'text-halo-width': 1.5,
      },
    },
  ];
}
