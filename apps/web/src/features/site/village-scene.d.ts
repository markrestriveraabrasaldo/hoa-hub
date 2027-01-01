import type { VillageView } from './village-flight.ts';

/**
 * Builds the village in small steps, so that the page can scroll meanwhile, and draws it on the
 * canvas. Resolves with nothing when the device draws it too slowly to move. Rejects when the
 * device cannot draw 3D, and when the signal says to stop.
 */
export function makeVillageScene(
  canvas: HTMLCanvasElement,
  options?: { readonly signal?: AbortSignal; readonly isMoving?: boolean },
): Promise<VillageView | null>;
