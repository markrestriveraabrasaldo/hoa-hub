import type { MapLot, PointShape, ShapeId } from './map-style.ts';

/** A block's name, and where on the map it goes. */
export interface BlockLabel {
  readonly id: number;
  readonly name: string;
  readonly shape: PointShape;
}

type Position = PointShape['coordinates'];

/** "Block 5, Lot 12" or "B5 L12": what comes before the lot is its block. */
const BLOCK_AND_LOT =
  /^(?<block>.*\b(?:block|blk\.?|b)\s*\w+)[\s,]+(?:lot|l)\.?\s*(?<lot>\d\w*)$/iu;

/**
 * Labels like a printed site plan: a block's name once, in the middle of the
 * block, and only the number on each lot. HOAs type the names of their lots,
 * so a name that does not start with a block stays whole.
 */
export function labelLots(lots: readonly MapLot[]): {
  readonly lotLabels: ReadonlyMap<ShapeId, string>;
  readonly blockLabels: readonly BlockLabel[];
} {
  const lotLabels = new Map<ShapeId, string>();
  const blocks = new Map<string, Position[]>();
  for (const { id, name, shape } of lots) {
    const { block, lot } = BLOCK_AND_LOT.exec(name.trim())?.groups ?? {};
    lotLabels.set(id, lot ?? name);
    if (block !== undefined) {
      const corners = shape.type === 'Point' ? [shape.coordinates] : shape.coordinates.flat();
      const known = blocks.get(block);
      if (known === undefined) {
        blocks.set(block, corners);
      } else {
        known.push(...corners);
      }
    }
  }
  const blockLabels = [...blocks].map(([name, corners], index) => ({
    id: index + 1,
    name,
    shape: { type: 'Point' as const, coordinates: middleOf(corners) },
  }));
  return { lotLabels, blockLabels };
}

/** The corner nearest to the middle, so that the name of a bent block is still on the block. */
function middleOf(corners: readonly Position[]): Position {
  const middle: Position = [
    corners.reduce((sum, [longitude]) => sum + longitude, 0) / corners.length,
    corners.reduce((sum, [, latitude]) => sum + latitude, 0) / corners.length,
  ];
  const distance = ([longitude, latitude]: Position) =>
    Math.hypot(longitude - middle[0], latitude - middle[1]);
  return corners.reduce((nearest, corner) =>
    distance(corner) < distance(nearest) ? corner : nearest,
  );
}
