import { type Map as MapLibreMap, Marker } from 'maplibre-gl';
import styles from './hoa-map.module.css';
import type { MapPlace, Position } from './map-style.ts';
import type { PlaceType } from './shapes.ts';

/** Line icons on a 24 by 24 grid, like the rest of the app's. */
const ICONS: Readonly<Record<PlaceType, string>> = {
  gate: 'M4 21V7M20 21V7M4 10h16M4 15h16M9 10v5M15 10v5',
  guardhouse: 'M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z',
  clubhouse: 'M3 10l9-6 9 6M5 9v11h14V9M10 20v-6h4v6',
  pool: 'M3 14c2 0 2-1.5 4.5-1.5S10 14 12 14s2-1.5 4.5-1.5S19 14 21 14M3 19c2 0 2-1.5 4.5-1.5S10 19 12 19s2-1.5 4.5-1.5S19 19 21 19M8 12V6a2 2 0 0 1 4 0M16 12V6a2 2 0 0 1 4 0M8 9h8',
  park: 'M12 21v-6M12 3l5 6h-3l4 6H6l4-6H7z',
  court: 'M4 5h16v14H4zM12 5v14M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  chapel: 'M12 2v7M9.5 4.5h5M12 9l7 5v7H5v-7zM10 21v-4h4v4',
  playground: 'M5 21L9 4h6l4 17M10 4v9M14 4v9M9 13h6',
  parking: 'M4 4h16v16H4zM10 17V8h3a2.5 2.5 0 0 1 0 5h-3',
  other: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
};

export interface PlacePin {
  readonly key: MapPlace['id'];
  readonly element: HTMLButtonElement;
}

/** A place as a button with the icon of its type, so that the keyboard reaches it too. */
export function addPlacePin(
  map: MapLibreMap,
  { id, name, shape }: MapPlace,
  type: PlaceType,
  onPress: () => void,
): PlacePin {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = styles['pin'] ?? '';
  element.setAttribute('aria-label', name);
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[type]);
  icon.append(path);
  element.append(icon);
  element.addEventListener('click', (event) => {
    // The map under it would look for a lot there.
    event.stopPropagation();
    onPress();
  });
  new Marker({ element }).setLngLat(shape.coordinates).addTo(map);
  return { key: id, element };
}

/** The words "Your home" over the caller's lot. What it is about is in the panel too. */
export function addHomePin(map: MapLibreMap, at: Position): void {
  const element = document.createElement('div');
  element.className = styles['home'] ?? '';
  element.setAttribute('aria-hidden', 'true');
  element.textContent = 'Your home';
  new Marker({ element, anchor: 'bottom' }).setLngLat(at).addTo(map);
}
