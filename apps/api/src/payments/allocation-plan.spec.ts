import { describe, expect, it } from 'vitest';
import { planAllocations } from './allocation-plan.js';

describe('planAllocations', () => {
  it('pays the oldest charge first, with the oldest money', () => {
    const plan = planAllocations(
      [
        { id: 1, unused: 100_000 },
        { id: 2, unused: 300_000 },
      ],
      0,
      [
        { id: 10, unpaid: 150_000 },
        { id: 11, unpaid: 150_000 },
        { id: 12, unpaid: 150_000 },
      ],
    );

    expect(plan).toEqual([
      { paymentId: 1, chargeId: 10, amount: 100_000 },
      { paymentId: 2, chargeId: 10, amount: 50_000 },
      { paymentId: 2, chargeId: 11, amount: 150_000 },
      { paymentId: 2, chargeId: 12, amount: 100_000 },
    ]);
  });

  it('never uses money that was refunded', () => {
    const payments = [
      { id: 1, unused: 50_000 },
      { id: 2, unused: 100_000 },
    ];
    const charges = [{ id: 10, unpaid: 150_000 }];

    expect(planAllocations(payments, 70_000, charges)).toEqual([
      { paymentId: 2, chargeId: 10, amount: 80_000 },
    ]);
    expect(planAllocations(payments, 150_000, charges)).toEqual([]);
  });

  it('plans nothing when there is no money or nothing to pay', () => {
    expect(planAllocations([], 0, [{ id: 10, unpaid: 1 }])).toEqual([]);
    expect(planAllocations([{ id: 1, unused: 1 }], 0, [])).toEqual([]);
  });
});
