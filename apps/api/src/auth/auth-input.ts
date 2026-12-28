import { z } from 'zod';

/** An email address as typed. Capitals and stray spaces are the same address. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address.').max(254));

/** The token from an emailed link. Only its shape is checked here. */
export const linkTokenSchema = z.string().min(1, 'The link is not complete.').max(200);
