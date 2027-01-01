import type { Place, PlaceChoices } from './announcements-api.ts';

const COUNT = new Intl.NumberFormat('en');
/** A card names this many places, and how many more there are. The opened post names all. */
const ON_A_CARD = 3;

const counted = (count: number, one: string) =>
  `${COUNT.format(count)} ${one}${count === 1 ? '' : 's'}`;
export const residentsText = (count: number): string => counted(count, 'resident');
export const guardsText = (count: number): string => counted(count, 'guard');

export const isSame = (one: Place, other: Place): boolean =>
  one.areaId === other.areaId && one.block === other.block;

/**
 * Everything that can be picked. A whole phase only when there is more than
 * one: all of the only one is the same as Residents only.
 */
export function pickable({ areas }: PlaceChoices): Place[] {
  return areas.flatMap(({ areaId, blocks }) => [
    ...(areaId === null || areas.length === 1 ? [] : [{ areaId, block: null }]),
    ...blocks.map(({ block }) => ({ areaId, block })),
  ]);
}

/** How many residents these places have. Each has one lot, so nobody counts twice. */
export function reachOf({ areas }: PlaceChoices, picked: readonly Place[]): number {
  let residents = 0;
  for (const area of areas) {
    if (picked.some((place) => isSame(place, { areaId: area.areaId, block: null }))) {
      residents += area.residents;
      continue;
    }
    for (const { block, residents: living } of area.blocks) {
      if (picked.some((place) => isSame(place, { areaId: area.areaId, block }))) {
        residents += living;
      }
    }
  }
  return residents;
}

/** What the picked places are called, in the order of the list. */
export function pickedNames({ areas }: PlaceChoices, picked: readonly Place[]): string[] {
  return pickable({ areas, lotsWithoutBlock: 0, guards: 0 })
    .filter((place) => picked.some((one) => isSame(one, place)))
    .map(({ areaId, block }) => {
      const name = areas.length === 1 ? null : areas.find((area) => area.areaId === areaId)?.name;
      const words = [name ?? undefined, block === null ? undefined : `Block ${block}`];
      return words.filter((word) => word !== undefined).join(', ');
    });
}

/** `Phase 2 and Phase 1, Block 5`. More than two are kept apart by semicolons, because a name can have a comma. */
export function placesText(names: readonly string[], most = names.length): string {
  const shown = names.slice(0, most);
  const more = names.length - shown.length;
  const text =
    shown.length === 2 && more === 0
      ? shown.join(' and ')
      : `${shown.join('; ')}${more === 0 ? '' : ` and ${String(more)} more`}`;
  // A block never stands apart from its number at the end of a line.
  return text.replaceAll('Block ', 'Block\u00A0');
}

export const shortPlacesText = (names: readonly string[]): string => placesText(names, ON_A_CARD);
