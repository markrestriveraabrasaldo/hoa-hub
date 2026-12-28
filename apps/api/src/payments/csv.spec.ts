import { describe, expect, it } from 'vitest';
import { csvLine } from './csv.js';

describe('a line of a CSV file', () => {
  it('joins its cells', () => {
    expect(csvLine(['Lot 4', '1500.00', ''])).toBe('Lot 4,1500.00,\r\n');
  });

  it('quotes a cell with a comma, a quote or a line break', () => {
    expect(csvLine(['Phase 2, Lot 4', 'the "big" one', 'a\nb'])).toBe(
      '"Phase 2, Lot 4","the ""big"" one","a\nb"\r\n',
    );
  });

  it.each(['=1+1', '+63 917', '-5', '@SUM(A1)', '\t=1+1', ' =1+1'])(
    'keeps a spreadsheet from running %j',
    (value) => {
      expect(csvLine([value])).toContain(`'${value}`);
    },
  );
});
