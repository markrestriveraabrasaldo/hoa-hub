import type { EmailMessage } from '../email/email-sender.js';

/**
 * The emails add-auth sends, as plain text. Each one is a function from what
 * it needs to the message, so the wording lives in one place and tests can
 * read it.
 */

/** Tells the owner that password sign-in to their account is blocked for 15 minutes. */
export function lockoutAlertEmail(to: string): EmailMessage {
  return {
    to,
    subject: 'Someone tried to sign in to your HOA Hub account',
    text: [
      'Someone entered the wrong password for your HOA Hub account 5 times in a row.',
      'To keep your account safe, signing in with your password is blocked for 15 minutes.',
      '',
      'If this was you, wait 15 minutes and try again.',
      'If this was not you, you do not need to do anything. Your password has not changed.',
    ].join('\n'),
  };
}
