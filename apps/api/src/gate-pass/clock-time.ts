import { z } from 'zod';

/** What a clock shows, such as `2026-12-29T14:00`, with no time zone. */
export function clockTime(message: string) {
  return z
    .string(message)
    .regex(/^20\d\d-\d\d-\d\dT\d\d:\d\d$/, { message, abort: true })
    .refine((typed) => {
      const read = new Date(`${typed}Z`);
      // JavaScript turns February 30 into March 2.
      return !Number.isNaN(read.getTime()) && read.toISOString().startsWith(typed);
    }, message);
}
