import { describe, expect, it } from 'vitest';
import type { StreetTiles } from './base-map.ts';
import {
  type HoaShapes,
  hoaMapStyle,
  LABELS_FROM_ZOOM,
  type MapColors,
  STREETS,
} from './map-style.ts';

const COLORS: MapColors = {
  ground: 'tan',
  paper: 'white',
  ink: 'black',
  muted: 'gray',
  brand: 'green',
  outline: 'brown',
  place: 'lightgreen',
  street: 'beige',
  building: 'silver',
};
const SHAPES: HoaShapes = {
  lots: [{ id: 5, name: 'Lot 5', shape: { type: 'Point', coordinates: [120.735, 15.205] } }],
  places: [],
  roads: [],
};
const TILES: StreetTiles = { type: 'vector', url: 'https://tiles.example.test/planet' };

describe('hoaMapStyle', () => {
  it('is a plain background with the HOA on it when there is no street map', () => {
    const style = hoaMapStyle(COLORS, SHAPES);

    expect(Object.keys(style.sources)).toEqual(['roads', 'lots', 'places']);
    expect(style.layers[0]).toMatchObject({ type: 'background' });
    // Fonts from the street map's address would take the labels down with it.
    expect(style).not.toHaveProperty('glyphs');
  });

  it('puts the street map between the background and everything the HOA drew', () => {
    const { layers, sources } = hoaMapStyle(COLORS, SHAPES, TILES);
    const fromStreets = layers.map((layer) => 'source' in layer && layer.source === STREETS);

    expect(sources[STREETS]).toEqual(TILES);
    expect(fromStreets.indexOf(true)).toBe(1);
    expect(fromStreets.lastIndexOf(true)).toBeLessThan(
      layers.findIndex((layer) => layer.id === 'roads'),
    );
  });

  it('shows lot numbers from street level only', () => {
    const names = hoaMapStyle(COLORS, SHAPES).layers.find((layer) => layer.id === 'lot-names');

    expect(names?.minzoom).toBe(LABELS_FROM_ZOOM);
    expect(LABELS_FROM_ZOOM).toBe(17);
  });
});
