import {
  answerFor,
  type PushAnswer,
  type PushMessage,
  PushSender,
  type PushTarget,
} from '../src/push/push-sender.js';

/** What a stand-in carrying service does for one address: answer with a code, not be reached, or hold the answer back. */
type Behaviour = number | 'down' | Promise<unknown>;

/**
 * Stands in for the carrying services of Apple, Google and the others in
 * tests. It calls nothing and keeps what it was asked to send.
 */
export class FakePushSender extends PushSender {
  /** Every notification that was taken, oldest first. */
  readonly taken: { readonly address: string; readonly message: PushMessage }[] = [];
  /** Every try, also those that failed. */
  readonly tries: string[] = [];
  private readonly behaviours = new Map<string, Behaviour>();
  private everywhere: Behaviour = 201;

  override async send({ address }: PushTarget, message: PushMessage): Promise<PushAnswer> {
    this.tries.push(address);
    const behaviour = this.behaviours.get(address) ?? this.everywhere;
    if (behaviour === 'down') {
      return { outcome: 'later', status: null };
    }
    if (typeof behaviour !== 'number') {
      await behaviour;
    }
    const answer = answerFor(typeof behaviour === 'number' ? behaviour : 201);
    if (answer.outcome === 'taken') {
      this.taken.push({ address, message });
    }
    return answer;
  }

  /** From now on, for one address or for all of them. */
  behave(behaviour: Behaviour, address?: string): void {
    if (address === undefined) {
      this.everywhere = behaviour;
    } else {
      this.behaviours.set(address, behaviour);
    }
  }

  /** What one device shows, oldest first. */
  sentTo(address: string): string[] {
    return this.taken.filter((one) => one.address === address).map(({ message }) => message.body);
  }

  /** Forgets everything. Call it in `beforeEach`. */
  reset(): void {
    this.taken.length = 0;
    this.forgetTries();
    this.behaviours.clear();
    this.everywhere = 201;
  }

  forgetTries(): void {
    this.tries.length = 0;
  }
}
