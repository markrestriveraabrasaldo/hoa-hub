import type { EmailMessage } from '../email/email-sender.js';
import type { InviteRole } from './auth.schema.js';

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

/** How long a verification link works (sign-in spec, "Email verification"). */
export const VERIFICATION_LINK_HOURS = 24;

/**
 * Carries the link that verifies an email address. The token sits after the
 * `#`, which browsers never send to a server, so it stays out of access logs
 * (SEC-7).
 */
export function verificationEmail(to: string, appUrl: string, token: string): EmailMessage {
  return {
    to,
    subject: 'Verify your email for HOA Hub',
    text: [
      'Open this link to verify your email address for HOA Hub:',
      '',
      `${appUrl}/verify-email#token=${token}`,
      '',
      `The link works once and expires in ${String(VERIFICATION_LINK_HOURS)} hours.`,
      'If you did not sign up for HOA Hub, you can ignore this email.',
    ].join('\n'),
  };
}

/** How long a password reset link works (sign-in spec, "Password reset"). */
export const RESET_LINK_HOURS = 1;

/** Carries the link that sets a new password. The token sits after the `#`, as above. */
export function passwordResetEmail(to: string, appUrl: string, token: string): EmailMessage {
  return {
    to,
    subject: 'Reset your HOA Hub password',
    text: [
      'Open this link to choose a new password for HOA Hub:',
      '',
      `${appUrl}/reset-password#token=${token}`,
      '',
      'The link works once and expires in 1 hour.',
      'If you did not ask for this, you can ignore this email. Your password has not changed.',
    ].join('\n'),
  };
}

/** How long an invite works (membership spec, "Invitations for HOA Admins and Security"). */
export const INVITE_LINK_DAYS = 7;

const INVITED_AS: Readonly<Record<InviteRole, string>> = {
  hoa_admin: 'an HOA Admin',
  security: 'a security guard',
};

/** Invites someone to run or guard an HOA. The token sits after the `#`, as above. */
export function inviteEmail(
  to: string,
  appUrl: string,
  invite: { readonly hoaName: string; readonly role: InviteRole; readonly token: string },
): EmailMessage {
  return {
    to,
    subject: `You are invited to ${invite.hoaName} on HOA Hub`,
    text: [
      `You are invited to join ${invite.hoaName} on HOA Hub as ${INVITED_AS[invite.role]}.`,
      'Open this link to create your account:',
      '',
      `${appUrl}/invite#token=${invite.token}`,
      '',
      `The link works once and expires in ${String(INVITE_LINK_DAYS)} days.`,
      'If you did not expect this, you can ignore this email.',
    ].join('\n'),
  };
}
