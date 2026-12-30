import { queryOptions } from '@tanstack/react-query';
import { fetchPlaces } from './hoa-api.ts';

/** Every list of lots, and the villages and phases that lots can be in. */
export const LOTS_KEY = ['lots'];

export const placesQuery = queryOptions({
  queryKey: [...LOTS_KEY, 'areas'],
  queryFn: ({ signal }) => fetchPlaces(signal),
});

export interface Place {
  readonly id: number;
  readonly name: string;
}

export interface PlaceGroup<T> {
  /** Empty for what has no village or phase. */
  readonly place: Place | null;
  readonly items: readonly T[];
}

/** The items of each village or phase together, in the order they came in. */
export function byPlace<T extends { readonly area: Place | null }>(
  items: readonly T[],
): PlaceGroup<T>[] {
  const groups = new Map<number, { place: Place | null; items: T[] }>();
  for (const item of items) {
    const id = item.area?.id ?? 0;
    const group = groups.get(id);
    if (group === undefined) {
      groups.set(id, { place: item.area, items: [item] });
    } else {
      group.items.push(item);
    }
  }
  return [...groups.values()];
}

/** `Phase 2` for `Maple Grove, Phase 2`, when every place is in the same village. */
export function shortNameOf(place: Place, places: readonly Place[]): string {
  const [village = '', ...rest] = place.name.split(', ');
  const isOneVillage = places.every(({ name }) => name.startsWith(`${village}, `));
  return isOneVillage && rest.length > 0 ? rest.join(', ') : place.name;
}

export interface LotLabel {
  /** What the number counts in, such as `Block 3`. Empty when the lot has only a number. */
  readonly block: string | null;
  /** Empty for a lot that goes by a name, such as `Corner lot`. */
  readonly number: string | null;
  /** The name without the phase, which stands above it. */
  readonly name: string;
}

/** How to draw a lot under the name of its phase: `Phase 2, Lot 14` is number 14 there. */
export function labelOf(lotName: string, place: Place | null): LotLabel {
  const name = withoutPlace(lotName, place);
  const [, block, number] = /^(?:(.{1,9}?),? )?lot (\S{1,4})$/i.exec(name) ?? [];
  return { block: block ?? null, number: number ?? null, name };
}

function withoutPlace(lotName: string, place: Place | null): string {
  if (place === null) {
    return lotName;
  }
  for (const start of [place.name, place.name.split(', ').at(-1) ?? place.name]) {
    const rest = lotName.slice(start.length).replace(/^[\s,]+/, '');
    const isWhole = /^[\s,]/.test(lotName.slice(start.length));
    if (isWhole && rest !== '' && lotName.toLowerCase().startsWith(start.toLowerCase())) {
      return rest;
    }
  }
  return lotName;
}
