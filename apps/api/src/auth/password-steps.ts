import { Injectable } from '@nestjs/common';
import type { Transaction } from './hoa-scope.js';

/** Whose password is new, and which of their devices asked for it. */
export interface NewPassword {
  readonly accountId: number;
  /** The address that the device which changed the password gets notifications at. A reset names none. */
  readonly deviceAddress: string | undefined;
}

/** What else has to happen when a password is changed or reset, in the transaction that ends the other sessions. */
export type PasswordStep = (tx: Transaction, change: NewPassword) => Promise<void>;

/**
 * Lets a module that builds on this one take part in a new password, without
 * this module knowing it, as `RemovalSteps` does for a removal. A step that
 * fails keeps the password as it was.
 */
@Injectable()
export class PasswordSteps {
  private readonly steps: PasswordStep[] = [];

  add(step: PasswordStep): void {
    this.steps.push(step);
  }

  async run(tx: Transaction, change: NewPassword): Promise<void> {
    for (const step of this.steps) {
      // One after the other: a transaction does one thing at a time.
      await step(tx, change);
    }
  }
}
