import { Injectable } from '@nestjs/common';
import type { Transaction } from './hoa-scope.js';

/** Who signs out, and where that device gets notifications, when it says so. */
export interface SignOut {
  readonly accountId: number;
  readonly deviceAddress: string;
}

/** What else has to happen when a device is signed out. */
export type SignOutStep = (tx: Transaction, leaving: SignOut) => Promise<void>;

/**
 * Lets a module that builds on this one take part in signing out, without this
 * module knowing it, as `RemovalSteps` does for a removal. It counts for the
 * account, whichever HOA is open and whatever that HOA has on.
 */
@Injectable()
export class SignOutSteps {
  private readonly steps: SignOutStep[] = [];

  add(step: SignOutStep): void {
    this.steps.push(step);
  }

  async run(tx: Transaction, leaving: SignOut): Promise<void> {
    for (const step of this.steps) {
      // One after the other: a transaction does one thing at a time.
      await step(tx, leaving);
    }
  }
}
