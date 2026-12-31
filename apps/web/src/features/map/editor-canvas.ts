import { GeolocateControl, type Map as MapLibreMap, type MapMouseEvent, Marker } from 'maplibre-gl';
import {
  type GeoJSONStoreGeometries,
  type SnapToCustom,
  TerraDraw,
  TerraDrawLineStringMode,
  TerraDrawModeUndoRedo,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import { loadStreetTiles } from './base-map.ts';
import type { CopySpot } from './copy-lot.ts';
import type { Corners } from './draft.ts';
import { toHex } from './hex-color.ts';
import styles from './hoa-map.module.css';
import {
  hoaMapStyle,
  notNamedByHoa,
  type HoaShapes,
  type MapColors,
  type Position,
  positionsOf,
  readMapColors,
  type Shape,
  shapeData,
} from './map-style.ts';
import { boundsOf, loadMapFonts, openMap } from './open-map.ts';
import { PLAN, PlanLayer } from './plan-layer.ts';
import type { Area } from './plan-placement.ts';

export type Tool = 'select' | 'trace' | 'pin' | 'place' | 'road' | 'block' | 'plan';

/** The plan image on the map. */
export interface PlanView {
  /** Works for a minute, which is enough to load the picture once. Nothing while it is asked for. */
  readonly url: string | undefined;
  readonly corners: Corners;
  readonly opacityPercent: number;
}

/** What the canvas shows. */
export interface CanvasView {
  readonly shapes: HoaShapes;
  readonly plan: PlanView | null;
  /** Empty when the map can only be looked at. */
  readonly tool: Tool | null;
  /** The key of the shape that is open. With the select tool its corners can be moved. */
  readonly selected: string | null;
  /** The free sides of the lot that is being copied, each with a + on it. */
  readonly spots: readonly CopySpot[];
}

/** In the window, as the sides of a box. */
export interface ClearPart {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface CanvasEvents {
  readonly onDraw: (shape: Shape) => void;
  /** How many corners or points the shape that is being drawn has by now. None when nothing is. */
  readonly onDrawing: (points: number) => void;
  readonly onSelect: (key: string | null) => void;
  readonly onReshape: (key: string, shape: Shape) => void;
  /** The + on this side of the lot was pressed. */
  readonly onCopy: (side: number) => void;
  readonly onPlacePlan: (corners: Corners) => void;
  /** The plan picture did not load. */
  readonly onPlanMissing: () => void;
  /** The part of the world that is in view, at first and after each move. */
  readonly onView: (area: Area) => void;
  /**
   * The part of the window where the map can be seen, while the editor lays
   * something over it. Nothing when all of the map can.
   */
  readonly clearTo: () => ClearPart | undefined;
  /** The device cannot tell where it is, or may not. */
  readonly onLocationMissing: (missing: boolean) => void;
  readonly onStreetsMissing: (missing: boolean) => void;
  readonly onFailure: (error: Error) => void;
}

export interface EditorCanvas {
  readonly show: (view: CanvasView) => void;
  /** Finishes the shape that is being drawn, as it is. */
  readonly finish: () => void;
  /** Takes back its last corner or point. */
  readonly undoPoint: () => void;
  /** Lets go of it. */
  readonly cancel: () => void;
  readonly close: () => void;
}

const MODES = {
  select: 'select',
  trace: 'polygon',
  pin: 'point',
  place: 'point',
  road: 'linestring',
  block: 'polygon',
  // The plan has its own handles.
  plan: 'static',
} as const satisfies Record<Tool, string>;
/** The drawing library's own mode for doing nothing. */
const LOOK_ONLY = 'static';

const MODE_OF_SHAPE = { Polygon: 'polygon', Point: 'point', LineString: 'linestring' } as const;
/** The layers a shape can be picked from, places over lots over roads. */
const PICKABLE = ['place-pins', 'lot-pins', 'lot-shapes', 'roads'];
/** How near a tap or a new corner has to be, in pixels. */
const NEAR = 14;
/** The part of a + that takes a tap goes this far from its middle, in pixels. */
const PLUS_REACH = 22;
/** How far a + is from the middle of its lot at least, so that no two are under one finger. */
const PLUS_ROOM = 2 * PLUS_REACH;
/** The buttons of the map itself, on its right side. */
const CONTROLS_WIDTH = 78;
/** Our lowest layer. The plan goes right under it. */
const LOWEST = 'roads';
/** A block has four corners, so the last one finishes it. */
const CORNERS_OF_BLOCK = 4;
/** How many corners or points one shape can have, which is what the backend takes. */
const MAX_POINTS = 500;
/** About a centimetre, which is what the backend keeps. */
const DECIMALS = 7;

/**
 * The map of the editor. Our own layers draw the whole draft, and the drawing
 * library holds only the one shape that is being drawn or moved, so the
 * editor stays quick with thousands of lots. Gives back how to show something
 * else, and how to close it.
 */
export function openEditorCanvas(
  container: HTMLElement,
  label: string,
  first: CanvasView,
  events: CanvasEvents,
): EditorCanvas {
  const closing = new AbortController();
  let view = first;
  let desk: DrawingDesk | undefined;

  const open = async () => {
    await loadMapFonts();
    if (closing.signal.aborted) {
      return;
    }
    const colors = readMapColors(container);
    const bounds = boundsOf(view.shapes);
    for (const corner of view.plan?.corners ?? []) {
      bounds.extend(corner);
    }
    const map = openMap(
      container,
      label,
      bounds,
      hoaMapStyle(colors, view.shapes),
      events.onStreetsMissing,
    );
    closing.signal.addEventListener('abort', () => {
      desk?.stop();
      map.remove();
    });
    await map.once('style.load');
    if (closing.signal.aborted) {
      return;
    }
    desk = new DrawingDesk(map, colors, events);
    if (view.tool !== null) {
      addLocator(map, events.onLocationMissing);
      // They found the place by hand.
      map.on('dragstart', () => {
        events.onLocationMissing(false);
      });
    }
    const tellView = () => {
      const area = map.getBounds();
      events.onView([area.getWest(), area.getSouth(), area.getEast(), area.getNorth()]);
    };
    map.on('moveend', tellView);
    tellView();
    desk.show(view);
    try {
      addStreets(
        map,
        hoaMapStyle(colors, view.shapes, { streets: await loadStreetTiles(closing.signal) }),
      );
    } catch {
      if (!closing.signal.aborted) {
        events.onStreetsMissing(true);
      }
    }
  };
  open().catch((error: unknown) => {
    events.onFailure(error instanceof Error ? error : new Error('The map did not open.'));
  });

  return {
    show(next) {
      view = next;
      desk?.show(next);
    },
    finish() {
      desk?.finish();
    },
    undoPoint() {
      desk?.undoPoint();
    },
    cancel() {
      desk?.cancel();
    },
    close() {
      closing.abort();
    },
  };
}

/** The "my location" button. It asks once for each tap, and only moves the map (design Decision 14). */
function addLocator(map: MapLibreMap, onMissing: (missing: boolean) => void): void {
  const control = new GeolocateControl({
    positionOptions: { enableHighAccuracy: true, timeout: 15_000 },
    fitBoundsOptions: { maxZoom: 17 },
  });
  control.on('geolocate', () => {
    onMissing(false);
  });
  control.on('error', () => {
    onMissing(true);
  });
  map.addControl(control, 'top-right');
  // When the browser said no before, the button is off and does nothing. A tap on it then lands on
  // what is around it (see the styles), so one still learns why.
  const button = map.getContainer().querySelector('.maplibregl-ctrl-geolocate');
  button?.parentElement?.addEventListener('click', () => {
    if (button.matches(':disabled')) {
      onMissing(true);
    }
  });
}

/** Puts the street map under and between our own layers, and leaves what is being drawn alone. */
function addStreets(map: MapLibreMap, style: ReturnType<typeof hoaMapStyle>): void {
  for (const [name, source] of Object.entries(style.sources)) {
    if (map.getSource(name) === undefined) {
      map.addSource(name, source);
    }
  }
  let above: string | undefined;
  for (const layer of style.layers.toReversed()) {
    if (map.getLayer(layer.id) === undefined) {
      map.addLayer(layer, above);
    }
    // The plan is not part of the style. It covers the streets and lies under the HOA's own roads.
    above = layer.id === LOWEST && map.getLayer(PLAN) !== undefined ? PLAN : layer.id;
  }
}

class DrawingDesk {
  private readonly map: MapLibreMap;
  private looking: ReturnType<typeof setTimeout> | undefined;
  private readonly events: CanvasEvents;
  private readonly draw: TerraDraw;
  private readonly plan: PlanLayer;
  /** By side, so that the one that was pressed keeps the keyboard when it moves on. */
  private readonly spots = new Map<number, Marker>();
  /** The corners of the shape that is being drawn, one step for each. */
  private readonly placed = new TerraDrawModeUndoRedo({ maxStackSize: MAX_POINTS });
  private points = 0;
  private shown: CanvasView | undefined;
  /** Not for someone who can only look. */
  private isEditing = false;
  /** The tool as the finger or the mouse button went down. */
  private pressedWith: Tool | null = null;
  /** The shape the drawing library holds, as it was given or last changed. */
  private inHand: { readonly key: string; readonly shape: Shape } | undefined;

  constructor(map: MapLibreMap, colors: MapColors, events: CanvasEvents) {
    this.map = map;
    this.events = events;
    this.draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: drawingModes(colors, this.snap),
      undoRedo: { modeLevel: this.placed },
    });
    this.plan = new PlanLayer(map, LOWEST, events.onPlacePlan, events.onPlanMissing);
    this.draw.start();
    this.draw.setMode(LOOK_ONLY);
    this.draw.on('finish', (id, { action }) => {
      const drawn = this.draw.getSnapshotFeature(id);
      const shape = drawn === undefined ? undefined : toShape(drawn.geometry);
      if (shape === undefined) {
        return;
      }
      if (action !== 'draw') {
        const key = String(id);
        this.inHand = { key, shape };
        this.events.onReshape(key, shape);
        return;
      }
      // After the library is done with it. From then on our own layers draw it.
      queueMicrotask(() => {
        if (this.draw.enabled && this.draw.hasFeature(id)) {
          this.draw.removeFeatures([id]);
        }
        this.events.onDraw(shape);
      });
    });
    this.draw.on('change', this.countPoints);
    this.draw.on('history', this.countPoints);
    map.getCanvasContainer().addEventListener('pointerdown', this.notePress, { capture: true });
    map.on('click', this.pick);
  }

  show(view: CanvasView): void {
    const before = this.shown;
    this.shown = view;
    const held = this.inHand?.key;
    if (before?.tool !== view.tool) {
      this.putDown();
      this.draw.setMode(view.tool === null ? LOOK_ONLY : MODES[view.tool]);
      this.isEditing ||= view.tool !== null;
      if (this.isEditing) {
        // Two quick taps finish a shape. The library allows zooming with them again as soon as it
        // is done, so the second tap would also move the map.
        this.map.doubleClickZoom.disable();
      }
    }
    this.plan.show(view.plan, view.tool === 'plan');
    if (before?.spots !== view.spots) {
      this.showSpots(view.spots);
    }
    this.takeInHand(view);
    if (before?.shapes !== view.shapes || held !== this.inHand?.key) {
      this.drawShapes(view.shapes);
    }
    const isPlanNew =
      view.tool === 'plan' &&
      view.plan !== null &&
      (before?.tool !== 'plan' || before.plan === null);
    const areSpotsNew = view.spots.length > 0 && before?.spots !== view.spots;
    if (before !== undefined && (before.selected !== view.selected || isPlanNew || areSpotsNew)) {
      // The map ends its own movement after the tap that drew or picked this, so ours comes later.
      clearTimeout(this.looking);
      this.looking = setTimeout(() => {
        this.bringIntoView(view);
      });
    }
  }

  /**
   * Ends a shape without a tap on its last corner. The pointer may be anywhere
   * by now, so only the corners that were placed count.
   */
  finish(): void {
    const drawn = this.draw.getSnapshot().find(({ properties }) => properties['currentlyDrawing']);
    const { points } = this;
    if (drawn === undefined || points === 0) {
      return;
    }
    const shape = toShape(drawn.geometry);
    this.cancel();
    if (shape.type === 'LineString') {
      this.events.onDraw({ ...shape, coordinates: shape.coordinates.slice(0, points) });
    } else if (shape.type === 'Polygon') {
      const corners = (shape.coordinates[0] ?? []).slice(0, points);
      this.events.onDraw({ ...shape, coordinates: [[...corners, ...corners.slice(0, 1)]] });
    }
  }

  undoPoint(): void {
    this.draw.undo();
  }

  cancel(): void {
    // Starting a mode over lets go of what it was drawing.
    this.draw.setMode(this.draw.getMode());
    this.countPoints();
  }

  private readonly countPoints = (): void => {
    const points = this.draw.getModeState() === 'drawing' ? this.placed.undoSize() : 0;
    if (points === this.points) {
      return;
    }
    this.points = points;
    this.events.onDrawing(points);
    if (this.shown?.tool === 'block' && points === CORNERS_OF_BLOCK) {
      // After the library is done with this tap.
      queueMicrotask(() => {
        this.finish();
      });
    }
  };

  stop(): void {
    clearTimeout(this.looking);
    this.plan.close();
    this.map
      .getCanvasContainer()
      .removeEventListener('pointerdown', this.notePress, { capture: true });
    this.map.off('click', this.pick);
    if (this.draw.enabled) {
      this.draw.stop();
    }
  }

  /** Gives the selected shape to the drawing library, so its corners can be moved. */
  private takeInHand({ shapes, tool, selected }: CanvasView): void {
    const shape =
      tool === 'select' && selected !== null ? shapeWithKey(shapes, selected) : undefined;
    if (selected === null || shape === undefined) {
      this.putDown();
      return;
    }
    if (this.inHand?.key === selected && this.inHand.shape === shape) {
      return;
    }
    this.putDown();
    const [added] = this.draw.addFeatures([
      {
        id: selected,
        type: 'Feature',
        geometry: shape,
        properties: { mode: MODE_OF_SHAPE[shape.type] },
      },
    ]);
    // A shape it cannot hold still shows on our own layers, and can be drawn again.
    if (added?.valid === true) {
      this.draw.selectFeature(selected);
      this.inHand = { key: selected, shape };
    }
  }

  private putDown(): void {
    if (this.inHand !== undefined) {
      const { key } = this.inHand;
      this.inHand = undefined;
      this.draw.deselectFeature(key);
      this.draw.removeFeatures([key]);
    }
  }

  private showSpots(spots: readonly CopySpot[]): void {
    for (const [side, marker] of this.spots) {
      if (!spots.some((spot) => spot.side === side)) {
        marker.remove();
        this.spots.delete(side);
      }
    }
    for (const { side, name, middle } of spots) {
      const marker = this.spots.get(side) ?? this.addSpot(side, middle);
      marker.getElement().setAttribute('aria-label', `Put the copy on the ${name} side`);
      marker.setLngLat(middle);
    }
  }

  private addSpot(side: number, middle: Position): Marker {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = styles['spot'] ?? '';
    element.textContent = '+';
    element.addEventListener('click', (event) => {
      event.stopPropagation();
      this.events.onCopy(side);
    });
    const marker = new Marker({ element }).setLngLat(middle).addTo(this.map);
    this.spots.set(side, marker);
    return marker;
  }

  private drawShapes(shapes: HoaShapes): void {
    const held = this.inHand?.key;
    const rest = <T extends { readonly id: unknown }>(items: readonly T[]) =>
      items.filter(({ id }) => id !== held);
    const data = shapeData({
      lots: rest(shapes.lots),
      places: rest(shapes.places),
      roads: rest(shapes.roads),
    });
    for (const name of ['roads', 'lots', 'blocks', 'places'] as const) {
      const source = this.map.getSource(name);
      if (source !== undefined && 'setData' in source && typeof source.setData === 'function') {
        source.setData(data[name]);
      }
    }
    if (this.map.getLayer('street-names') !== undefined) {
      this.map.setFilter('street-names', notNamedByHoa(shapes.roads));
    }
  }

  /** Moves the map when what was picked, or the plan one lines up, is out of sight or under something. */
  private bringIntoView({ shapes, selected, tool, plan, spots }: CanvasView): void {
    const lot = shapes.lots.filter(({ id }) => id === selected);
    const places = shapes.places.filter(({ id }) => id === selected);
    const bounds = boundsOf({ lots: lot, places, roads: [] });
    if (tool === 'plan') {
      for (const corner of plan?.corners ?? []) {
        bounds.extend(corner);
      }
    }
    if (bounds.isEmpty()) {
      return;
    }
    const center = bounds.getCenter();
    const { left, top, width, height } = this.map.getContainer().getBoundingClientRect();
    const clear = this.events.clearTo();
    const seen = {
      top: Math.max(0, (clear?.top ?? 0) - top),
      right: Math.min(width, (clear?.right ?? Infinity) - left),
      bottom: Math.min(height, (clear?.bottom ?? Infinity) - top),
      left: Math.max(0, (clear?.left ?? 0) - left),
    };
    const from = this.map.project(center);
    const pluses = spots.map(({ middle }) => this.map.project(middle));
    const isHidden =
      from.x < seen.left || from.x > seen.right || from.y < seen.top || from.y > seen.bottom;
    const isPlusHidden = pluses.some(
      ({ x, y }) =>
        x < seen.left + PLUS_REACH ||
        x > seen.right - CONTROLS_WIDTH ||
        y < seen.top + PLUS_REACH ||
        y > seen.bottom - PLUS_REACH,
    );
    const nearest = Math.min(...pluses.map((plus) => plus.dist(from)));
    if (!isHidden && !isPlusHidden && nearest >= PLUS_ROOM) {
      return;
    }
    // Closer until each + can be tapped, or further away until all of them are in sight.
    const across = Math.max(...pluses.map(({ x }) => Math.abs(x - from.x)));
    const down = Math.max(...pluses.map(({ y }) => Math.abs(y - from.y)));
    const fitting = Math.min(
      1,
      ((seen.right - seen.left) / 2 - CONTROLS_WIDTH) / across,
      ((seen.bottom - seen.top) / 2 - PLUS_REACH) / down,
    );
    const scale = pluses.length === 0 ? 1 : Math.max(PLUS_ROOM / nearest, fitting);
    this.map.easeTo({
      // To the middle of the part that can be seen.
      center,
      zoom: this.map.getZoom() + Math.log2(scale),
      offset: [(seen.left + seen.right - width) / 2, (seen.top + seen.bottom - height) / 2],
    });
  }

  private readonly notePress = (): void => {
    this.pressedWith = this.shown?.tool ?? null;
  };

  private readonly pick = ({ point, lngLat }: MapMouseEvent): void => {
    // The tap that drops a place goes back to selecting before its click
    // arrives here, and that click must not close the new place again.
    if (this.shown?.tool !== 'select' || this.pressedWith !== 'select') {
      return;
    }
    const onOpenShape = this.draw.getFeaturesAtLngLat(lngLat, { pointerDistance: NEAR });
    if (onOpenShape.length > 0) {
      return;
    }
    const near = this.map.queryRenderedFeatures(
      [
        [point.x - NEAR / 2, point.y - NEAR / 2],
        [point.x + NEAR / 2, point.y + NEAR / 2],
      ],
      { layers: PICKABLE },
    );
    // What is right under the pointer goes before what is only near it.
    const [exact] = this.map.queryRenderedFeatures(point, { layers: PICKABLE });
    const key: unknown = (exact ?? near[0])?.properties['id'];
    this.events.onSelect(typeof key === 'string' ? key : null);
  };

  /**
   * Puts a new corner exactly on a corner that is there already, so that lots
   * share an edge and roads meet, with no gap and no overlap.
   */
  private readonly snap: SnapToCustom = ({ lng, lat, containerX, containerY }, { unproject }) => {
    if (this.shown === undefined) {
      return undefined;
    }
    const { shapes, tool } = this.shown;
    const isRoad = tool === 'road' || this.inHand?.shape.type === 'LineString';
    const reach = Math.abs(unproject(containerX + NEAR, containerY).lng - lng);
    // A degree of longitude is shorter than one of latitude.
    const squeeze = Math.cos((lat * Math.PI) / 180);
    let nearest: Position | undefined;
    let shortest = reach * squeeze;
    for (const { id, shape } of isRoad ? shapes.roads : shapes.lots) {
      if (id === this.inHand?.key || shape.type === 'Point') {
        continue;
      }
      for (const position of positionsOf(shape)) {
        const distance = Math.hypot((position[0] - lng) * squeeze, position[1] - lat);
        if (distance < shortest) {
          shortest = distance;
          nearest = position;
        }
      }
    }
    return nearest;
  };
}

function shapeWithKey({ lots, places, roads }: HoaShapes, key: string): Shape | undefined {
  return [...lots, ...places, ...roads].find(({ id }) => id === key)?.shape;
}

function drawingModes(colors: MapColors, snap: SnapToCustom) {
  const brand = toHex(colors.brand);
  const paper = toHex(colors.paper);
  const snapping = { toCustom: snap, showSnappingPoint: true };
  const corners = { snappable: { toCustom: snap }, draggable: true, deletable: true };
  // Only corners move. A finger that pans the map must not push a whole lot aside.
  const byCorners = { feature: { coordinates: { ...corners, midpoints: true } } };
  return [
    new TerraDrawSelectMode({
      // Picking a shape, and taking one off the map, is up to the editor.
      pointerDistance: NEAR,
      allowManualSelection: false,
      allowManualDeselection: false,
      keyEvents: null,
      flags: { polygon: byCorners, linestring: byCorners, point: { feature: { draggable: true } } },
      styles: {
        selectedPolygonColor: paper,
        selectedPolygonFillOpacity: 0.7,
        selectedPolygonOutlineColor: brand,
        selectedPolygonOutlineWidth: 3,
        selectedLineStringColor: brand,
        selectedLineStringWidth: 5,
        selectedPointColor: paper,
        selectedPointWidth: 9,
        selectedPointOutlineColor: brand,
        selectedPointOutlineWidth: 4,
        selectionPointColor: paper,
        selectionPointWidth: 7,
        selectionPointOutlineColor: brand,
        selectionPointOutlineWidth: 2,
        midPointColor: brand,
        midPointWidth: 4,
        midPointOutlineColor: paper,
        midPointOutlineWidth: 1,
      },
    }),
    new TerraDrawPolygonMode({
      snapping,
      pointerDistance: NEAR,
      showCoordinatePoints: true,
      styles: {
        fillColor: paper,
        fillOpacity: 0.5,
        outlineColor: brand,
        outlineWidth: 3,
        closingPointColor: brand,
        closingPointWidth: 7,
        closingPointOutlineColor: paper,
        closingPointOutlineWidth: 2,
        coordinatePointColor: paper,
        coordinatePointWidth: 5,
        coordinatePointOutlineColor: brand,
        coordinatePointOutlineWidth: 2,
        snappingPointColor: brand,
        snappingPointWidth: 6,
        snappingPointOutlineColor: paper,
      },
    }),
    new TerraDrawLineStringMode({
      snapping,
      pointerDistance: NEAR,
      showCoordinatePoints: true,
      styles: {
        lineStringColor: brand,
        lineStringWidth: 5,
        closingPointColor: brand,
        closingPointWidth: 7,
        closingPointOutlineColor: paper,
        snappingPointColor: brand,
        snappingPointWidth: 6,
        snappingPointOutlineColor: paper,
      },
    }),
    new TerraDrawPointMode({ styles: { pointColor: brand, pointOutlineColor: paper } }),
  ];
}

function round([longitude = 0, latitude = 0]: readonly number[]): Position {
  return [Number(longitude.toFixed(DECIMALS)), Number(latitude.toFixed(DECIMALS))];
}

/** A drawn geometry as the draft keeps it. */
function toShape(geometry: GeoJSONStoreGeometries): Shape {
  switch (geometry.type) {
    case 'Polygon':
      return { type: 'Polygon', coordinates: geometry.coordinates.map((ring) => ring.map(round)) };
    case 'LineString':
      return { type: 'LineString', coordinates: geometry.coordinates.map(round) };
    case 'Point':
    default:
      return { type: 'Point', coordinates: round(geometry.coordinates) };
  }
}
