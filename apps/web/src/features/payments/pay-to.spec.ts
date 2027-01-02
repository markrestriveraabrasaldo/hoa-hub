import { describe, expect, it } from 'vitest';
import { payLines, toCopy } from './pay-to.ts';

describe('the numbers in where to pay', () => {
  it('Number in a line: takes it out, with the words beside it', () => {
    expect(
      payLines('GCash: 0917 000 0000\nBDO 0000-1234-5678 (HOA savings)\n+63 917 000 0000'),
    ).toEqual([
      { text: 'GCash', number: '0917 000 0000' },
      { text: 'BDO, (HOA savings)', number: '0000-1234-5678' },
      { text: '', number: '+63 917 000 0000' },
    ]);
  });

  it('No number: stays as the HOA wrote it', () => {
    const lines = ['Cash at the office, 9 AM to 5 PM', 'Pay ₱1,500.00 by 2027-01-15', 'Room 12'];
    expect(payLines(lines.join('\n\n'))).toEqual(lines.map((text) => ({ text })));
  });

  it('More than one in a line: keeps the line, and gives each number', () => {
    expect(payLines('GCash 0917 000 0000 or 0918 000 0000')).toEqual([
      { text: 'GCash 0917 000 0000 or 0918 000 0000' },
      { text: '', number: '0917 000 0000' },
      { text: '', number: '0918 000 0000' },
    ]);
  });

  it('Copied: has no spaces and dashes, and keeps a plus', () => {
    expect(toCopy('0000-1234 5678')).toBe('000012345678');
    expect(toCopy('+63 917 000 0000')).toBe('+639170000000');
  });
});
