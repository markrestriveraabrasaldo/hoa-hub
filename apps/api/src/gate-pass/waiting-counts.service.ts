import { Injectable } from '@nestjs/common';
import type { Caller } from '../auth/caller.js';
import type { HoaFeature } from '../auth/hoa-features.js';
import { HoaScope } from '../auth/hoa-scope.js';
import { countWaitingRequests } from '../auth/member-requests.service.js';
import { waitingRefunds } from '../payments/refunds.service.js';
import { waitingPayments } from '../payments/reviews.service.js';
import { payments, refundRequests } from '../payments/payments.schema.js';
import { passes } from './gate-pass.schema.js';
import { waitingPasses } from './pass-approvals.service.js';

/** How many things wait for an admin on each page. Counts only, nobody's details. */
export interface WaitingCounts {
  readonly requests: number;
  /** Payments to review, and credit to send back, which is on the same page. */
  readonly payments: number;
  readonly passes: number;
}

/** It is in this module because the others know nothing of passes. */
@Injectable()
export class WaitingCountsService {
  constructor(private readonly scope: HoaScope) {}

  of(caller: Caller, now = new Date()): Promise<WaitingCounts> {
    const has = (feature: HoaFeature) => caller.membership?.features.includes(feature) === true;
    return this.scope.runFor(caller, async (data) => ({
      requests: await countWaitingRequests(data),
      payments: has('dues')
        ? (await data.tx.$count(payments, waitingPayments(data))) +
          (await data.tx.$count(refundRequests, waitingRefunds(data)))
        : 0,
      passes: has('gate_passes') ? await data.tx.$count(passes, waitingPasses(data, now)) : 0,
    }));
  }
}
