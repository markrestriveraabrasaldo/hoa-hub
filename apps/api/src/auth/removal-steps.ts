import { Injectable } from '@nestjs/common';
import type { HoaData } from './hoa-scope.js';

/** Who is removed from the HOA. */
export interface Removal {
  readonly accountId: number;
  /** False when they go on in another HOA, so what belongs to the account stays (add-second-hoa, Decision 9). */
  readonly wasLastPlace: boolean;
}

/** What else has to happen when someone is removed from an HOA, in the transaction that removes them. */
export type RemovalStep = (data: HoaData, removal: Removal) => Promise<void>;

/**
 * Lets a module that builds on this one take part in a removal, without this
 * module knowing it. A module adds its step once, in `onModuleInit`. A step
 * that fails keeps the person from being removed.
 */
@Injectable()
export class RemovalSteps {
  private readonly steps: RemovalStep[] = [];

  add(step: RemovalStep): void {
    this.steps.push(step);
  }

  async run(data: HoaData, removal: Removal): Promise<void> {
    for (const step of this.steps) {
      // One after the other: a transaction does one thing at a time.
      await step(data, removal);
    }
  }
}
