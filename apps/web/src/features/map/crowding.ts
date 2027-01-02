/** Where something is in the map's window, in pixels. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** What the icon of a place takes with its name under it. */
const ROOM = { x: 62, y: 50 };
/** Half of an icon, and a little air. */
const ICON = 20;

/**
 * Says for each place whether it has no room of its own, because its icon would lie over what is
 * there already. The first one of two that meet keeps its icon.
 */
export function findCrowded(
  places: readonly Spot[],
  taken: readonly Spot[] = [],
): readonly boolean[] {
  const roomy = [...taken];
  return places.map((at) => {
    const isCrowded = roomy.some(
      ({ x, y }) => Math.abs(x - at.x) < ROOM.x && Math.abs(y - at.y) < ROOM.y,
    );
    if (!isCrowded) {
      roomy.push(at);
    }
    return isCrowded;
  });
}

/**
 * How far the map has to move to the left, or to the right when it is less than 0, so that no icon
 * lies under the buttons at its right side, which start at `edge`. It is the shortest way, and
 * nothing when that is longer than `most`.
 */
export function stepAside(
  icons: readonly number[],
  { edge, width, most }: { readonly edge: number; readonly width: number; readonly most: number },
): number {
  const isClear = (step: number) =>
    icons.every((x) => x + ICON - step <= edge || x - ICON - step >= width);
  // Each icon ends up right beside the buttons, or right outside the map.
  const ways = [0, ...icons.flatMap((x) => [x + ICON - edge, x - ICON - width])];
  return (
    ways
      .filter((step) => Math.abs(step) <= most && isClear(step))
      .toSorted((a, b) => Math.abs(a) - Math.abs(b))[0] ?? 0
  );
}
