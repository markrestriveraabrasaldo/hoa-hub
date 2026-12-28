import { z } from 'zod';
import { PASSWORD_PROBLEM_MESSAGES, passwordProblem } from './password-rules.js';

/** An email address as typed. Capitals and stray spaces are the same address. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address.').max(254));

/** The token from an emailed link. Only its shape is checked here. */
export const linkTokenSchema = z.string().min(1, 'The link is not complete.').max(200);

/** A password being set. The rules are checked before anything else happens (sign-in spec, "Password rules"). */
export const newPasswordSchema = z.string().superRefine((password, context) => {
  const problem = passwordProblem(password);
  if (problem !== undefined) {
    context.addIssue({ code: 'custom', message: PASSWORD_PROBLEM_MESSAGES[problem] });
  }
});
