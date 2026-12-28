import type { Map as MapLibreMap } from 'maplibre-gl';
import { DUES_PATTERNS, type MapColors } from './map-style.ts';

/** Drawn at twice the size, to be sharp on a phone. */
const SHARPNESS = 2;
const DOT = { every: 6, radius: 1.1 };
/** 45° stripes that are 6 px apart repeat every 8.5 px across. */
const STRIPE = { every: 8.5, width: 2 };

/** The dots and stripes of the dues view, so that the lots that are late do not rest on color alone. */
export function addDuesPatterns(map: MapLibreMap, { dots, stripes }: MapColors): void {
  map.addImage(
    DUES_PATTERNS.partly_paid,
    tile(DOT.every, (canvas) => {
      canvas.fillStyle = dots;
      canvas.arc(DOT.every / 2, DOT.every / 2, DOT.radius, 0, 2 * Math.PI);
      canvas.fill();
    }),
    { pixelRatio: SHARPNESS },
  );
  map.addImage(
    DUES_PATTERNS.overdue,
    tile(STRIPE.every, (canvas) => {
      canvas.strokeStyle = stripes;
      canvas.lineWidth = STRIPE.width;
      // One through the middle, and the corners of the two beside it.
      for (const shift of [-STRIPE.every, 0, STRIPE.every]) {
        canvas.moveTo(shift - STRIPE.every, 2 * STRIPE.every);
        canvas.lineTo(shift + 2 * STRIPE.every, -STRIPE.every);
      }
      canvas.stroke();
    }),
    { pixelRatio: SHARPNESS },
  );
}

/** A square that repeats, with nothing behind what is drawn on it. */
function tile(size: number, draw: (canvas: CanvasRenderingContext2D) => void): ImageData {
  const pixels = size * SHARPNESS;
  const canvas = document.createElement('canvas');
  canvas.width = pixels;
  canvas.height = pixels;
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('This browser cannot draw the patterns of the dues view.');
  }
  context.scale(SHARPNESS, SHARPNESS);
  draw(context);
  return context.getImageData(0, 0, pixels, pixels);
}
