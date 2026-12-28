import { type ImageSource, type Map as MapLibreMap, Marker } from 'maplibre-gl';
import type { Corners } from './draft.ts';
import type { PlanView } from './editor-canvas.ts';
import type { Position } from './map-style.ts';
import styles from './plan-layer.module.css';
import { middleOfPlan, moveTo, resizeTo, topOfPlan, turnTo } from './plan-placement.ts';

/** The id of the plan's source and of its layer. */
export const PLAN = 'plan';

interface Handle {
  readonly marker: Marker;
  /** Where it belongs on a plan that lies here. */
  readonly on: (corners: Corners) => Position;
}

/** The plan image on the map, with handles to line it up while its tool is on. */
export class PlanLayer {
  private readonly map: MapLibreMap;
  private readonly below: string;
  private readonly onPlace: (corners: Corners) => void;
  private readonly onMissing: () => void;
  private url: string | undefined;
  /** Where it is on the screen, also halfway through a drag. */
  private corners: Corners | undefined;
  private handles: readonly Handle[] = [];

  constructor(
    map: MapLibreMap,
    /** The layer that the plan goes right under. */
    below: string,
    onPlace: (corners: Corners) => void,
    onMissing: () => void,
  ) {
    this.map = map;
    this.below = below;
    this.onPlace = onPlace;
    this.onMissing = onMissing;
    map.on('error', this.noteError);
  }

  show(plan: PlanView | null, canMove: boolean): void {
    if (plan?.url !== this.url) {
      this.takeDown();
    }
    if (plan?.url === undefined) {
      return;
    }
    this.corners = plan.corners;
    if (this.url === undefined) {
      this.url = plan.url;
      this.map.addSource(PLAN, { type: 'image', url: plan.url, coordinates: plan.corners });
      this.map.addLayer({ id: PLAN, type: 'raster', source: PLAN }, this.below);
    }
    this.map.setPaintProperty(PLAN, 'raster-opacity', plan.opacityPercent / 100);
    if (!canMove) {
      this.dropHandles();
    } else if (this.handles.length === 0) {
      this.handles = this.makeHandles();
    }
    this.place(plan.corners);
  }

  close(): void {
    this.map.off('error', this.noteError);
    this.dropHandles();
  }

  private readonly noteError = (event: object): void => {
    if ('sourceId' in event && event.sourceId === PLAN) {
      this.onMissing();
    }
  };

  private takeDown(): void {
    this.dropHandles();
    if (this.url !== undefined) {
      this.map.removeLayer(PLAN);
      this.map.removeSource(PLAN);
      this.url = undefined;
      this.corners = undefined;
    }
  }

  private dropHandles(): void {
    for (const { marker } of this.handles) {
      marker.remove();
    }
    this.handles = [];
  }

  private place(corners: Corners): void {
    this.corners = corners;
    this.map.getSource<ImageSource>(PLAN)?.setCoordinates(corners);
    for (const { marker, on } of this.handles) {
      marker.setLngLat(on(corners));
    }
  }

  private makeHandles(): Handle[] {
    const corner = (index: 0 | 1 | 2 | 3, name: string) =>
      this.makeHandle(
        `Resize the plan from its ${name} corner`,
        styles.corner,
        (corners) => corners[index],
        (corners, to) => resizeTo(corners, index, to),
      );
    return [
      this.makeHandle('Move the plan', styles.move, middleOfPlan, moveTo),
      corner(0, 'top left'),
      corner(1, 'top right'),
      corner(2, 'bottom right'),
      corner(3, 'bottom left'),
      this.makeHandle('Turn the plan', styles.turn, topOfPlan, turnTo),
    ];
  }

  private makeHandle(
    label: string,
    look: string | undefined,
    on: Handle['on'],
    drag: (corners: Corners, to: Position) => Corners,
  ): Handle {
    const element = document.createElement('div');
    element.className = `${styles.handle ?? ''} ${look ?? ''}`;
    element.title = label;
    const marker = new Marker({ element, draggable: true });
    marker.setLngLat(this.corners === undefined ? [0, 0] : on(this.corners)).addTo(this.map);
    element.setAttribute('aria-label', label);
    // Always from where the plan was, so that small roundings do not add up.
    let before = this.corners;
    marker.on('dragstart', () => {
      before = this.corners;
    });
    marker.on('drag', () => {
      if (before !== undefined) {
        const { lng, lat } = marker.getLngLat();
        this.place(drag(before, [lng, lat]));
      }
    });
    marker.on('dragend', () => {
      if (this.corners !== undefined) {
        this.onPlace(this.corners);
      }
    });
    return { marker, on };
  }
}
