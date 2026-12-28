import type { PublishedLot } from './map-api.ts';

const WORDS = /[\p{L}\p{N}]+/gu;
const byName = new Intl.Collator('en', { numeric: true });

const wordsOf = (text: string): readonly string[] => text.toLowerCase().match(WORDS) ?? [];

/**
 * The lots whose name has every word that was typed. "14" finds Lot 14 of each
 * block first, then the lots of Block 14, then Lot 114. "5 12" finds Block 5,
 * Lot 12.
 */
export function searchLots(lots: readonly PublishedLot[], typed: string): PublishedLot[] {
  const asked = wordsOf(typed);
  if (asked.length === 0) {
    return [];
  }
  return lots
    .map((lot) => ({ lot, rank: rankOf(wordsOf(lot.name), asked) }))
    .filter(({ rank }) => rank !== undefined)
    .toSorted(
      (one, other) =>
        (one.rank ?? 0) - (other.rank ?? 0) || byName.compare(one.lot.name, other.lot.name),
    )
    .map(({ lot }) => lot);
}

/** Lower is better. Nothing when the name lacks a word that was typed. */
function rankOf(name: readonly string[], asked: readonly string[]): number | undefined {
  if (!asked.every((word) => name.some((part) => part.includes(word)))) {
    return undefined;
  }
  if (!asked.every((word) => name.includes(word))) {
    return 2;
  }
  // The number of the lot is the last word of its name.
  return name.at(-1) === asked.at(-1) ? 0 : 1;
}
