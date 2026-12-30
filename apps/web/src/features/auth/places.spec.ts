import { describe, expect, it } from 'vitest';
import { labelOf, shortNameOf } from './places.ts';

const PHASE_2 = { id: 2, name: 'Maple Grove, Phase 2' };

describe('how a lot is drawn under its phase', () => {
  it.each([
    ['Phase 2, Lot 14', null, '14', 'Lot 14'],
    ['Maple Grove, Phase 2, Lot 14', null, '14', 'Lot 14'],
    ['Phase 2 Lot 3A', null, '3A', 'Lot 3A'],
    ['Block 3, Lot 12', 'Block 3', '12', 'Block 3, Lot 12'],
    ['Corner lot', null, null, 'Corner lot'],
    // It is in another phase than its name says, so the name stays whole.
    ['Phase 20, Lot 14', 'Phase 20', '14', 'Phase 20, Lot 14'],
    ['Phase 2', null, null, 'Phase 2'],
  ])('%s', (lotName, block, number, name) => {
    expect(labelOf(lotName, PHASE_2)).toEqual({ block, number, name });
  });

  it('keeps the whole name of a lot without a phase', () => {
    expect(labelOf('Phase 2, Lot 14', null)).toEqual({
      block: 'Phase 2',
      number: '14',
      name: 'Phase 2, Lot 14',
    });
  });
});

it('names the village only when there are two', () => {
  const other = { id: 3, name: 'Aspen, Phase 1' };
  const village = { id: 4, name: 'Aspen' };

  expect(shortNameOf(PHASE_2, [PHASE_2])).toBe('Phase 2');
  expect(shortNameOf(PHASE_2, [PHASE_2, other])).toBe('Maple Grove, Phase 2');
  expect(shortNameOf(village, [PHASE_2, village])).toBe('Aspen');
});
