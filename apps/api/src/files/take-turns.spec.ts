import { setTimeout as wait } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { takeTurns } from './take-turns.js';

describe('takeTurns', () => {
  it('never runs more than the limit, and runs everything in order', async () => {
    const inTurn = takeTurns(2);
    const started: number[] = [];
    let running = 0;
    let most = 0;

    const results = await Promise.all(
      [0, 1, 2, 3, 4].map((number) =>
        inTurn(async () => {
          started.push(number);
          running += 1;
          most = Math.max(most, running);
          await wait(5);
          running -= 1;
          return number;
        }),
      ),
    );

    expect(results).toEqual([0, 1, 2, 3, 4]);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(most).toBe(2);
  });

  it('gives the turn to the next one when work fails', async () => {
    const inTurn = takeTurns(1);
    const failed = inTurn(() => Promise.reject(new Error('Broken PDF')));
    const next = inTurn(() => Promise.resolve('done'));

    await expect(failed).rejects.toThrow('Broken PDF');
    await expect(next).resolves.toBe('done');
  });
});
