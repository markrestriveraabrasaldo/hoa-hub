import { describe, expect, it } from 'vitest';
import type { StreetTiles } from './base-map.ts';
import type { DuesStatus } from './dues.ts';
import {
  type HoaShapes,
  hoaMapStyle,
  LABELS_FROM_ZOOM,
  type MapColors,
  type Position,
  shapeData,
  type ShapeId,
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
  paidUp: 'mint',
  due: 'yellow',
  partlyPaid: 'orange',
  overdue: 'crimson',
  noBills: 'darkgray',
  dots: 'sienna',
  stripes: 'maroon',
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

    expect(Object.keys(style.sources)).toEqual(['roads', 'lots', 'blocks', 'places', 'route']);
    expect(style.layers[0]).toMatchObject({ type: 'background' });
    // Fonts from the street map's address would take the labels down with it.
    expect(style).not.toHaveProperty('glyphs');
  });

  it('puts the street map under what the HOA drew, with street names over its roads and lots', () => {
    const { layers, sources } = hoaMapStyle(COLORS, SHAPES, { streets: TILES });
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

  it('gives each lot its dues, and the word that a pin shows, because it has no room for a pattern', () => {
    const [x, y] = [120.735, 15.205];
    const traced = {
      id: 'traced',
      name: 'Lot 7',
      shape: {
        type: 'Polygon' as const,
        coordinates: [[[x, y] as Position, [x + 1, y] as Position, [x, y + 1] as Position]],
      },
    };
    const { lots } = shapeData(
      { ...SHAPES, lots: [...SHAPES.lots, traced, { ...traced, id: 'unknown' }] },
      new Map<ShapeId, DuesStatus>([
        [5, 'overdue'],
        ['traced', 'partly_paid'],
      ]),
    );

    expect(lots.features).toMatchObject([
      { properties: { label: 'Lot 5', dues: 'overdue', duesWord: 'Overdue' } },
      { properties: { label: 'Lot 7', dues: 'partly_paid' } },
      { properties: { label: 'Lot 7', dues: '', duesWord: '' } },
    ]);
  });

  it('draws a route over the lots, and marks the lot it leads to', () => {
    const line = { type: 'LineString' as const, coordinates: [[120.7, 15.2] as Position] };
    const { sources, layers } = hoaMapStyle(COLORS, SHAPES, {
      route: { to: 5, from: null, line, isAlongRoads: false },
    });
    const ids = layers.map(({ id }) => id);

    expect(sources['route']).toMatchObject({
      data: { features: [{ geometry: line, properties: { kind: 'straight' } }] },
    });
    expect(ids.indexOf('route-dashes')).toBeGreaterThan(ids.indexOf('lot-names'));
    expect(JSON.stringify(layers.find(({ id }) => id === 'lot-shapes'))).toContain(
      '["get","id"],5',
    );
    expect(hoaMapStyle(COLORS, SHAPES).sources['route']).toMatchObject({ data: { features: [] } });
  });

  it('puts a pattern over the lots that are partly paid or overdue', () => {
    const { layers } = hoaMapStyle(COLORS, SHAPES);
    const ids = layers.map(({ id }) => id);

    expect(ids.indexOf('lot-patterns')).toBe(ids.indexOf('lot-shapes') + 1);
    expect(JSON.stringify(layers.find(({ id }) => id === 'lot-patterns'))).toContain(
      '["partly_paid","overdue"]',
    );
  });

  it('shows lot numbers and block names from street level only', () => {
    const names = hoaMapStyle(COLORS, SHAPES).layers.filter(({ id }) =>
      ['lot-names', 'block-names'].includes(id),
    );

    expect(names.map(({ minzoom }) => minzoom)).toEqual([LABELS_FROM_ZOOM, LABELS_FROM_ZOOM]);
    expect(LABELS_FROM_ZOOM).toBe(17);
  });
});
