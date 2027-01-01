import { Injectable } from '@nestjs/common';
import type { Caller } from './caller.js';

/** How many new things this person has in the HOA that `caller` names. */
export type CountNewThings = (caller: Caller) => Promise<number>;

/**
 * Lets the module that has the bell say how many new things a person has in an
 * HOA, without this module knowing it, as `RemovalSteps` does for a removal.
 * Without one there are none.
 */
@Injectable()
export class NewThings {
  private counter: CountNewThings = () => Promise.resolve(0);

  countWith(counter: CountNewThings): void {
    this.counter = counter;
  }

  count(caller: Caller): Promise<number> {
    return this.counter(caller);
  }
}
