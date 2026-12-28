import { Injectable } from '@nestjs/common';
import { asc, eq, gte } from 'drizzle-orm';
import { lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { InvalidInputError } from '../errors/app-errors.js';
import { billingBasics } from './dues-settings.service.js';
import { type Day, dayIn, monthOf } from './hoa-calendar.js';
import type { Centavos } from './money.js';
import { PAYMENT_AUDIT_ACTIONS, recordPaymentEvents } from './payment-audit.js';
import { lotDuesOverrides } from './payments.schema.js';

export interface CustomAmount {
  readonly monthlyAmount: Centavos;
  /** The 1st of the first month it is used for. */
  readonly startsOn: Day;
}

/** Monthly amounts for single lots (billing spec, "Custom amount for a specific lot"). */
@Injectable()
export class LotAmountsService {
  constructor(private readonly scope: HoaScope) {}

  /** The lot's custom amounts, earliest first. Usually none or one, and one more that starts later. */
  list(caller: Caller, lotId: number): Promise<CustomAmount[]> {
    return this.scope.runFor(caller, async (data) => {
      await data.get(lots, lotId);
      return data.tx
        .select({
          monthlyAmount: lotDuesOverrides.monthlyAmount,
          startsOn: lotDuesOverrides.startsOn,
        })
        .from(lotDuesOverrides)
        .where(data.owns(lotDuesOverrides, eq(lotDuesOverrides.lotId, lotId)))
        .orderBy(asc(lotDuesOverrides.startsOn));
    });
  }

  /** Used from the month it starts until it is removed. It takes the place of any that would start later. */
  async set(
    caller: Caller,
    lotId: number,
    { monthlyAmount, startsOn }: CustomAmount,
    now = new Date(),
  ): Promise<void> {
    await this.scope.runFor(caller, async (data) => {
      await lockLot(data, lotId);
      const { currency, timeZone } = await billingBasics(data);
      if (startsOn < monthOf(dayIn(timeZone, now))) {
        throw new InvalidInputError([
          { field: 'startsOn', message: 'Pick this month or a later one.' },
        ]);
      }
      await data.tx
        .delete(lotDuesOverrides)
        .where(
          data.owns(
            lotDuesOverrides,
            eq(lotDuesOverrides.lotId, lotId),
            gte(lotDuesOverrides.startsOn, startsOn),
          ),
        );
      await data.tx
        .insert(lotDuesOverrides)
        .values({ hoaId: data.hoaId, lotId, monthlyAmount, startsOn });
      await recordPaymentEvents(data, caller, [
        {
          action: PAYMENT_AUDIT_ACTIONS.lotAmountSet,
          lotId,
          details: { to: monthlyAmount, currency, startsOn },
        },
      ]);
    });
  }

  /** From the next bill on, the lot pays the HOA's amount again. */
  async remove(caller: Caller, lotId: number): Promise<void> {
    await this.scope.runFor(caller, async (data) => {
      await lockLot(data, lotId);
      const removed = await data.tx
        .delete(lotDuesOverrides)
        .where(data.owns(lotDuesOverrides, eq(lotDuesOverrides.lotId, lotId)))
        .returning({ id: lotDuesOverrides.id });
      if (removed.length > 0) {
        await recordPaymentEvents(data, caller, [
          { action: PAYMENT_AUDIT_ACTIONS.lotAmountRemoved, lotId },
        ]);
      }
    });
  }
}

/** Two admins changing one lot's amount take turns. Another HOA's lot does not exist. */
async function lockLot(data: HoaData, lotId: number): Promise<void> {
  await data.get(lots, lotId);
  await data.tx
    .select({ id: lots.id })
    .from(lots)
    .where(data.owns(lots, eq(lots.id, lotId)))
    .for('update');
}
