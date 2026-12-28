import type { Centavos } from './money.js';

export interface UnpaidCharge {
  readonly id: number;
  readonly unpaid: Centavos;
}

export interface UnusedPayment {
  readonly id: number;
  /** What was received and not yet applied to a charge. */
  readonly unused: Centavos;
}

export interface PlannedAllocation {
  readonly paymentId: number;
  readonly chargeId: number;
  readonly amount: Centavos;
}

/**
 * Decides which payment pays which charge (design Decision 3). Both lists come
 * oldest first: the oldest charge is paid first, with the oldest money.
 * Money that was refunded is taken off the oldest payments before anything
 * else, so it is never used twice.
 */
export function planAllocations(
  payments: readonly UnusedPayment[],
  refunded: Centavos,
  charges: readonly UnpaidCharge[],
): PlannedAllocation[] {
  let stillRefunded = refunded;
  const money = payments.map(({ id, unused }) => {
    const gone = Math.min(stillRefunded, unused);
    stillRefunded -= gone;
    return { id, left: unused - gone };
  });

  const plan: PlannedAllocation[] = [];
  for (const charge of charges) {
    let owed = charge.unpaid;
    for (const payment of money) {
      const amount = Math.min(owed, payment.left);
      if (amount > 0) {
        plan.push({ paymentId: payment.id, chargeId: charge.id, amount });
        payment.left -= amount;
        owed -= amount;
      }
    }
  }
  return plan;
}
