import { z } from 'zod';
import { RESIDENCIES } from './auth.schema.js';
import { PASSWORD_PROBLEM_MESSAGES, passwordProblem } from './password-rules.js';

/** An email address as typed. Capitals and stray spaces are the same address. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address.').max(254));

/** A name of a person, an HOA or a lot: something, and at most 100 characters. */
export function nameSchema(emptyMessage: string) {
  return z.string().trim().min(1, emptyMessage).max(100, 'Use at most 100 characters.');
}

const MAX_PAGE_SIZE = 100;

/** Which part of a list to give (API-7). Numbers in an address arrive as text. */
export const pageSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(50),
});
export type PageInput = z.infer<typeof pageSchema>;

/** A search in a list. */
export const searchSchema = pageSchema.extend({
  search: z.string().trim().max(100).default(''),
});

/** One page of a list, with how many rows the whole list has. */
export interface Page<T> {
  readonly items: readonly T[];
  readonly total: number;
}

/** The id of a row picked in a form. */
export function idSchema(message: string) {
  return z.number(message).int(message).positive(message).max(Number.MAX_SAFE_INTEGER, message);
}

/** A row's id in an address. */
export const idParamSchema = z.strictObject({
  id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
export type IdParam = z.infer<typeof idParamSchema>;

/** Someone in an HOA, where the HOA is in the address too: `hoas/:id/members/:memberId`. */
export const hoaMemberParamSchema = idParamSchema.extend({ memberId: idParamSchema.shape.id });
export type HoaMemberParam = z.infer<typeof hoaMemberParamSchema>;

/** A code from an authenticator app, or a backup code. */
export const typedCodeSchema = z
  .string()
  .trim()
  .min(1, 'Type the code.')
  .max(20, 'That code is too long.');

/** The token from an emailed link. Only its shape is checked here. */
export const linkTokenSchema = z.string().min(1, 'The link is not complete.').max(200);

/** A password being set. The rules are checked before anything else happens (sign-in spec, "Password rules"). */
export const newPasswordSchema = z.string().superRefine((password, context) => {
  const problem = passwordProblem(password);
  if (problem !== undefined) {
    context.addIssue({ code: 'custom', message: PASSWORD_PROBLEM_MESSAGES[problem] });
  }
});

/** Owner or tenant. */
export const residencySchema = z.enum(RESIDENCIES, 'Choose owner or tenant.');

/** An optional phone number. Kept as digits, with a `+` in front if it was typed. */
export const phoneSchema = z
  .string()
  .max(50, 'Enter a valid phone number.')
  .transform((typed) => typed.replaceAll(/[\s().-]/g, ''))
  .pipe(z.union([z.literal(''), z.string().regex(/^\+?\d{7,15}$/)], 'Enter a valid phone number.'))
  .transform((phone) => (phone === '' ? null : phone))
  .nullish()
  .transform((phone) => phone ?? null);

/** Where a resident lives, as they sign up. */
export const homeSchema = z.object({
  lotId: idSchema('Pick your lot from the list.'),
  residency: residencySchema,
  phone: phoneSchema,
});
export type HomeInput = z.infer<typeof homeSchema>;
