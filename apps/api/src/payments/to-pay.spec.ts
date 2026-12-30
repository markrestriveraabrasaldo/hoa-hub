import { describe, expect, it } from 'vitest';
import { splitOwed } from './to-pay.js';

const TODAY = '2026-12-31';
const bill = (unpaid: number, dueOn: string, description: string | null = null) => ({
  unpaid,
  dueOn,
  month: description === null ? `${dueOn.slice(0, 7)}-01` : null,
  description,
});
const NOVEMBER = bill(150_000, '2026-11-15');
const DECEMBER = bill(150_000, '2026-12-15');
const REPAIR = bill(50_000, '2027-01-10', 'Gate repair');
const JANUARY = bill(150_000, '2027-01-15');

describe('splitting what a lot owes', () => {
  it('adds up what is overdue, and names the oldest', () => {
    const { overdue, next } = splitOwed([NOVEMBER, DECEMBER, REPAIR, JANUARY], 0, TODAY);

    expect(overdue).toEqual({
      amount: 300_000,
      bills: 2,
      dueOn: '2026-11-15',
      month: '2026-11-01',
      description: null,
    });
    expect(next).toMatchObject({ amount: 50_000, bills: 1, description: 'Gate repair' });
  });

  it('is not overdue on the due date itself', () => {
    const { overdue, next } = splitOwed([bill(100, TODAY)], 0, TODAY);

    expect(overdue).toBeNull();
    expect(next).toMatchObject({ amount: 100, dueOn: TODAY });
  });

  it('puts bills with the same due date together', () => {
    const { next } = splitOwed([REPAIR, bill(20_000, '2027-01-10', 'Lamp')], 0, TODAY);

    expect(next).toMatchObject({ amount: 70_000, bills: 2, description: 'Gate repair' });
  });

  it('takes the money that waits off the oldest bills first', () => {
    const { overdue, next } = splitOwed([NOVEMBER, DECEMBER, REPAIR], 200_000, TODAY);

    expect(overdue).toMatchObject({ amount: 100_000, bills: 1, dueOn: '2026-12-15' });
    expect(next).toMatchObject({ amount: 50_000 });
  });

  it('has nothing left when more waits than is owed', () => {
    expect(splitOwed([DECEMBER], 500_000, TODAY)).toEqual({ overdue: null, next: null });
  });
});
