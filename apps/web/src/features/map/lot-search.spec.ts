import { describe, expect, it } from 'vitest';
import { searchLots } from './lot-search.ts';

const lots = [
  'Block 14, Lot 2',
  'Block 2, Lot 114',
  'Block 10, Lot 14',
  'Block 2, Lot 14',
  'Block 5, Lot 12',
  'Block 12, Lot 5',
].map((name) => ({
  key: name,
  name,
  street: null,
  shape: { type: 'Point' as const, coordinates: [120.735, 15.205] as [number, number] },
}));
const found = (typed: string) => searchLots(lots, typed).map(({ name }) => name);

describe('searchLots', () => {
  it('puts the lots with that number first, in the order of their blocks', () => {
    expect(found('14')).toEqual([
      'Block 2, Lot 14',
      'Block 10, Lot 14',
      'Block 14, Lot 2',
      'Block 2, Lot 114',
    ]);
  });

  it('takes a block and a lot, in any spelling', () => {
    expect(found('5 12')).toEqual(['Block 5, Lot 12', 'Block 12, Lot 5']);
    expect(found('  BLOCK 5,lot 12 ')).toEqual(['Block 5, Lot 12', 'Block 12, Lot 5']);
  });

  it('finds nothing for an unknown lot, or before anything is typed', () => {
    expect(found('99')).toEqual([]);
    expect(found('  , ')).toEqual([]);
  });
});
