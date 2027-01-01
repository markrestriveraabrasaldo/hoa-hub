import { Injectable, type OnModuleInit } from '@nestjs/common';
import { eq, not, or } from 'drizzle-orm';
import type { HoaData } from '../auth/hoa-scope.js';
import { RemovalSteps } from '../auth/removal-steps.js';
import { passes } from './gate-pass.schema.js';
import { isUsable } from './pass-status.js';
import { hasCheckedIn } from './passes.service.js';

/**
 * Cancels the passes of someone who is removed, whose visitors have not come
 * in yet (passes spec, "Removed members' passes"), and those of their household
 * staff. A visitor who is inside can still check out.
 */
@Injectable()
export class RemovedMembersService implements OnModuleInit {
  constructor(private readonly removal: RemovalSteps) {}

  onModuleInit(): void {
    this.removal.add((data, { accountId }) => this.cancelPasses(data, accountId));
  }

  private async cancelPasses(data: HoaData, accountId: number, now = new Date()): Promise<void> {
    const theirs = data.owns(passes, eq(passes.createdByAccountId, accountId), isUsable(now));
    // First the lock and then the visits, so that a check-in at this moment is not missed.
    await data.tx.select({ id: passes.id }).from(passes).where(theirs).for('update');
    await data.tx
      .update(passes)
      .set({ status: 'cancelled', updatedAt: now })
      .where(data.owns(passes, theirs, or(not(hasCheckedIn(data)), eq(passes.type, 'staff'))));
  }
}
