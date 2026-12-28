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
  problem: 'red',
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

    expect(Object.keys(style.sources)).toEqual(['roads', 'lots', 'blocks', 'places']);
    expect(style.layers[0]).toMatchObject({ type: 'background' });
    // Fonts from the street map's address would take the labels down with it.
    expect(style).not.toHaveProperty('glyphs');
  });

  it('puts the street map under what the HOA drew, with street names over its roads and lots', () => {
    const { layers, sources } = hoaMapStyle(COLORS, SHAPES, TILES);
    const ids = layers.map((layer) => layer.id);

    expect(sources[STREETS]).toEqual(TILES);
    const order = [
      'ground',
      'street-lines',
      'roads',
      'lot-names',
      'street-names',
      'block-names',
      'place-pins',
    ];
    expect(ids.filter((id) => order.includes(id))).toEqual(order);
  });

  it('shows lot numbers and block names from street level only', () => {
    const names = hoaMapStyle(COLORS, SHAPES).layers.filter(({ id }) =>
      ['lot-names', 'block-names'].includes(id),
    );

    expect(names.map(({ minzoom }) => minzoom)).toEqual([LABELS_FROM_ZOOM, LABELS_FROM_ZOOM]);
    expect(LABELS_FROM_ZOOM).toBe(17);
  });
});
