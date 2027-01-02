import { createRoot } from 'react-dom/client';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/800.css';
import '../../../docs/design/tokens/paper-pass.css';
import '../src/base.css';
import { HoaMap } from '../src/features/map/hoa-map.tsx';
import type { HoaShapes } from '../src/features/map/map-style.ts';

// Made up, on the slopes of Mount Arayat, where there are no homes.
const EAST = 120.735;
const NORTH = 15.205;
const LOT_WIDTH = 0.0001;
const LOT_DEPTH = 0.0002;

const madeUpVillage: HoaShapes = {
  lots: Array.from({ length: 12 }, (_, index) => {
    const west = EAST - 0.0004 + (index % 6) * LOT_WIDTH;
    const south = index < 6 ? NORTH + 0.00005 : NORTH - 0.00005 - LOT_DEPTH;
    const id = index + 1;
    return {
      id,
      name: `Lot ${id}`,
      // The last one is still a pin.
      shape:
        id === 12
          ? { type: 'Point', coordinates: [west + LOT_WIDTH / 2, south + LOT_DEPTH / 2] }
          : {
              type: 'Polygon',
              coordinates: [
                [
                  [west, south],
                  [west + LOT_WIDTH, south],
                  [west + LOT_WIDTH, south + LOT_DEPTH],
                  [west, south + LOT_DEPTH],
                  [west, south],
                ],
              ],
            },
    };
  }),
  places: [
    { id: 1, name: 'North Gate', shape: { type: 'Point', coordinates: [EAST - 0.0006, NORTH] } },
    {
      id: 2,
      name: 'Clubhouse',
      shape: { type: 'Point', coordinates: [EAST + 0.0005, NORTH + 0.0001] },
    },
  ],
  roads: [
    {
      id: 1,
      shape: {
        type: 'LineString',
        coordinates: [
          [EAST - 0.0006, NORTH],
          [EAST + 0.0006, NORTH],
        ],
      },
    },
  ],
};

// A real subdivision, if this computer has one in `map.local.json`. Git ignores
// that file: the repo is public, and it must not hold real addresses.
const onThisComputer = import.meta.glob<HoaShapes>('./map.local.json', {
  eager: true,
  import: 'default',
});
const shapes = onThisComputer['./map.local.json'] ?? madeUpVillage;

const root = document.getElementById('root');
if (root === null) {
  throw new Error('map.html has no #root element.');
}

// It fills the window already.
const stay = () => undefined;

createRoot(root).render(
  <div style={{ height: '100dvh' }}>
    <HoaMap label="Map of the test village" shapes={shapes} isBig={false} onBig={stay} />
  </div>,
);
