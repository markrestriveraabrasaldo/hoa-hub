import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { HoaHasNoLotsError } from '../auth/auth-errors.js';
import { lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { HoaScope } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import { billingBasics } from './dues-settings.service.js';
import type { Day } from './hoa-calendar.js';
import { applyCredit } from './ledger.js';
import type { Centavos } from './money.js';
import { PAYMENT_AUDIT_ACTIONS, recordPaymentEvents } from './payment-audit.js';
import { charges } from './payments.schema.js';

export interface NewCharge {
  /** Empty for every lot of the HOA. */
  readonly lotId: number | null;
  readonly description: string;
  readonly amount: Centavos;
  readonly dueOn: Day;
}

/** One-off charges (billing spec, "One-off charges"). */
@Injectable()
export class ChargesService {
  constructor(private readonly scope: HoaScope) {}

  /** Adds the charge, uses any credit for it, and says how many lots got it. */
  add(caller: Caller, { lotId, description, amount, dueOn }: NewCharge): Promise<{ lots: number }> {
    return this.scope.runFor(caller, async (data) => {
      const charged = await data.tx
        .select({ id: lots.id })
        .from(lots)
        .where(data.owns(lots, lotId === null ? undefined : eq(lots.id, lotId)));
      if (charged.length === 0) {
        throw lotId === null ? new HoaHasNoLotsError() : new NotFoundError();
      }
      await data.tx.insert(charges).values(
        charged.map(({ id }) => ({
          hoaId: data.hoaId,
          lotId: id,
          kind: 'one_off' as const,
          description,
          amount,
          dueOn,
        })),
      );
      await applyCredit(data, lotId === null ? undefined : [lotId]);
      const { currency } = await billingBasics(data);
      await recordPaymentEvents(data, caller, [
        {
          action: PAYMENT_AUDIT_ACTIONS.chargeAdded,
          ...(lotId === null ? {} : { lotId }),
          // Not the description: an admin may have typed a name, and an entry can never be erased.
          details: { amount, currency, dueOn },
        },
      ]);
      return { lots: charged.length };
    });
  }
}
