import type { Draft } from './draft.ts';
import type { MapProblem } from './map-editor-api.ts';

/** How a shape is called in a sentence. */
export function nameOf(key: string, { lots, places, roads }: Draft): string {
  const lot = lots.find((each) => each.key === key);
  if (lot !== undefined) {
    return lot.lotName ?? 'a shape without a lot';
  }
  const place = places.find((each) => each.key === key);
  if (place !== undefined) {
    return place.name.trim() || 'a place without a name';
  }
  const road = roads.find((each) => each.key === key);
  return road === undefined ? 'a shape' : road.name?.trim() || 'a road';
}

/** `Lot 9 overlaps Lot 10`. */
export function sentenceOf(problem: MapProblem, draft: Draft): string {
  const name = nameOf(problem.key, draft);
  const sentence = {
    lot_crosses_itself: `the outline of ${name} crosses itself`,
    lot_not_linked: `${name}: pick its lot`,
    lots_overlap: `${name} overlaps ${problem.kind === 'lots_overlap' ? nameOf(problem.otherKey, draft) : ''}`,
    place_name: `${name}: give it a name of up to 60 characters`,
    place_note: `${name}: its note is longer than 300 characters`,
  }[problem.kind];
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

const keysOf = (problem: MapProblem): readonly string[] =>
  problem.kind === 'lots_overlap' ? [problem.key, problem.otherKey] : [problem.key];

/**
 * The problems that may still be there. The list is of the last save, so a
 * shape that was taken off since then is not a problem any more.
 */
export function stillThere(
  problems: readonly MapProblem[],
  { lots, places }: Draft,
): readonly MapProblem[] {
  if (problems.length === 0) {
    return problems;
  }
  const drawn = new Set([...lots, ...places].map(({ key }) => key));
  return problems.filter((problem) => keysOf(problem).every((key) => drawn.has(key)));
}

/** The shapes to mark on the map. */
export function markedKeys(problems: readonly MapProblem[]): ReadonlySet<string> {
  return new Set(problems.flatMap((problem) => keysOf(problem)));
}
