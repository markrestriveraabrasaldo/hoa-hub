import { eq, sql } from 'drizzle-orm';
import { hoas } from '../auth/auth.schema.js';
import type { HoaData } from '../auth/hoa-scope.js';
import { InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { passes } from './gate-pass.schema.js';

export interface Times {
  readonly startsAt: Date;
  readonly endsAt: Date;
}

interface PassRules {
  readonly multiDay: boolean;
  /** An admin has to approve the pass before it starts. */
  readonly waits: boolean;
  /** The pass had this start already, which may have passed since. */
  readonly keepsStart?: boolean;
}

const HOUR = 60 * 60 * 1000;
const LONGEST = { oneVisit: 24 * HOUR, multiDay: 7 * 24 * HOUR };
/** Times are picked to the minute, so the minute that runs now has not passed yet. */
const MINUTE = 60 * 1000;

/** The moment that a clock where the HOA is shows this time, such as `2026-12-29T14:00`. */
export async function instantOf(data: HoaData, clockTime: string): Promise<Date> {
  const { timeZone } = await billingBasics(data);
  const [found] = await data.tx
    .select({
      at: sql<Date>`${clockTime}::timestamp AT TIME ZONE ${timeZone}`.mapWith(passes.startsAt),
    })
    .from(hoas)
    .where(eq(hoas.id, data.hoaId));
  if (found === undefined) {
    throw new NotFoundError();
  }
  return found.at;
}

/** The times, if a pass can have them (passes spec, "Create a pass"). */
export function checkedTimes(
  times: Times,
  { multiDay, waits, keepsStart = false }: PassRules,
  now: Date,
): Times {
  const { startsAt, endsAt } = times;
  if (!keepsStart && now.getTime() - startsAt.getTime() >= MINUTE) {
    throw wrong('startsAt', 'Pick a start that has not passed yet.');
  }
  if (waits && startsAt <= now) {
    throw wrong('startsAt', 'Pick a later start, so your admin can approve the pass first.');
  }
  if (endsAt <= startsAt) {
    throw wrong('endsAt', 'Pick an end after the start.');
  }
  if (endsAt <= now) {
    throw wrong('endsAt', 'Pick an end that has not passed yet.');
  }
  if (endsAt.getTime() - startsAt.getTime() > (multiDay ? LONGEST.multiDay : LONGEST.oneVisit)) {
    throw wrong(
      'endsAt',
      multiDay
        ? 'A multi-day pass lasts at most 7 days.'
        : 'A pass for one visit lasts at most 24 hours. Pick an earlier end, or a multi-day pass.',
    );
  }
  return times;
}

function wrong(field: string, message: string): InvalidInputError {
  return new InvalidInputError([{ field, message }]);
}
