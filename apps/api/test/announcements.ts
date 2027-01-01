import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { memberships } from '../src/auth/auth.schema.js';
import { turnFeature } from './features.js';
import type { FormFields } from './forms.js';
import type { TestDatabase } from './test-database.js';

/** Someone of a test, signed in. */
export interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}

/** Announcements start off for every HOA. This is the switch of the Product Owner. */
export async function turnAnnouncements(
  database: TestDatabase,
  hoaId: number,
  isOn: boolean,
): Promise<void> {
  await turnFeature(database, hoaId, 'announcements', isOn);
}

/** A new post as the form sends it, each time with a request key of its own. */
export function postFields(more: FormFields = {}): FormFields {
  return {
    title: 'Water interruption on Friday',
    text: 'There is no water from 9 AM to 3 PM while the main line is repaired.',
    audience: 'everyone',
    important: 'false',
    endsOn: '',
    requestKey: randomUUID(),
    ...more,
  };
}

export async function membershipIdOf(database: TestDatabase, accountId: number): Promise<number> {
  const [row] = await database.across((tx) =>
    tx.select({ id: memberships.id }).from(memberships).where(eq(memberships.accountId, accountId)),
  );
  return row?.id ?? 0;
}

const adminFacts = z.object({
  audience: z.string(),
  guardsSee: z.boolean(),
  hasEnded: z.boolean(),
  endDatePassed: z.boolean(),
  endedOn: z.string().nullable(),
  postedBy: z.string().nullable(),
  seenBy: z.strictObject({ seen: z.number(), readers: z.number() }).nullable(),
});

/** A post as the server answers it. Strict, so a test fails when an answer holds more than this. */
export const postView = z.strictObject({
  id: z.number(),
  title: z.string(),
  text: z.string(),
  hasPhoto: z.boolean(),
  isPinned: z.boolean(),
  isImportant: z.boolean(),
  postedOn: z.string(),
  editedOn: z.string().nullable(),
  endsOn: z.string().nullable(),
  isNew: z.boolean(),
  places: z.array(z.string()),
  admin: z.strictObject(adminFacts.shape).optional(),
});
export type PostAnswer = z.infer<typeof postView>;

export const postList = z.strictObject({
  items: z.array(postView),
  total: z.number(),
  today: z.string(),
});

export const idOf = (body: unknown): number => z.object({ id: z.number() }).parse(body).id;
export const problemsOf = (body: unknown): { field: string; message: string }[] =>
  z.object({ fields: z.array(z.object({ field: z.string(), message: z.string() })) }).parse(body)
    .fields;
