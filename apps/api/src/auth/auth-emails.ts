import type { EmailMessage } from '../email/email-sender.js';
import type { InviteRole } from './auth.schema.js';
import { pageOf } from './page-link.js';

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

const NOT_YOU = 'If this was not you, change your password now and tell whoever runs the app.';

/** Tells an admin that their sign-in code is set up, on a first or a new phone. */
export function signInCodeSetUpEmail(to: string): EmailMessage {
  return {
    to,
    subject: 'Your HOA Hub sign-in code is set up',
    text: [
      'An authenticator app was added to your HOA Hub account.',
      'We ask for its code when you sign in. An authenticator app that you used before no longer works.',
      '',
      NOT_YOU,
    ].join('\n'),
  };
}

/** Whoever typed the wrong codes got past the password, or past Google, so the password may be known. */
export function signInCodeLockedEmail(to: string): EmailMessage {
  return {
    to,
    subject: 'Someone typed wrong sign-in codes for your HOA Hub account',
    text: [
      'Someone signed in to your HOA Hub account and then typed a wrong code 5 times in a row.',
      'They did not get in. No code works for the next 15 minutes.',
      '',
      'If this was you, wait 15 minutes and try again.',
      NOT_YOU,
    ].join('\n'),
  };
}

export function signInCodeTurnedOffEmail(to: string): EmailMessage {
  return {
    to,
    subject: 'Your HOA Hub sign-in code was turned off',
    text: [
      'A Product Owner turned off the sign-in code of your HOA Hub account.',
      'You were signed out everywhere. When you sign in again, the app helps you set up a new code.',
      '',
      'If you did not ask for this, tell whoever runs the app.',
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
  estate_admin: 'an Estate Admin',
  security: 'a security guard',
};

/** Invites someone to run or guard an HOA or an estate. The token sits after the `#`, as above. */
export function inviteEmail(
  to: string,
  appUrl: string,
  invite: { readonly organisation: string; readonly role: InviteRole; readonly token: string },
): EmailMessage {
  return {
    to,
    subject: `You are invited to ${invite.organisation} on HOA Hub`,
    text: [
      `You are invited to join ${invite.organisation} on HOA Hub as ${INVITED_AS[invite.role]}.`,
      'Open this link to accept. If you have no account yet, you make one there:',
      '',
      `${appUrl}/invite#token=${invite.token}`,
      '',
      `The link works once and expires in ${String(INVITE_LINK_DAYS)} days.`,
      'If you did not expect this, you can ignore this email.',
    ].join('\n'),
  };
}

/** Invites someone to become a Product Owner, who is in no HOA. */
export function productOwnerInviteEmail(to: string, appUrl: string, token: string): EmailMessage {
  return {
    to,
    subject: 'You are invited to HOA Hub as a Product Owner',
    text: [
      'You are invited to become a Product Owner of HOA Hub.',
      'Open this link to create your account:',
      '',
      `${appUrl}/invite#token=${token}`,
      '',
      `The link works once and expires in ${String(INVITE_LINK_DAYS)} days.`,
      'If you did not expect this, you can ignore this email.',
    ].join('\n'),
  };
}

/**
 * For someone whose email already has an account when a sign-up arrives with
 * it. The sign-up page never says so, because anyone can type any address
 * there (SEC-8). Only the owner of the address is told.
 */
export function emailHasAccountEmail(to: string, appUrl: string): EmailMessage {
  return {
    to,
    subject: 'This email already has an HOA Hub account',
    text: [
      'Someone asked to join an HOA on HOA Hub with this email address.',
      'This email already has an account, so no new one was made, and nobody was asked to let you in.',
      '',
      `If this was you, sign in first: ${appUrl}/sign-in`,
      'Then open the join link of the HOA again. You can be in more than one HOA with one account.',
      `If you forgot your password, choose a new one here: ${appUrl}/forgot-password`,
      '',
      'If this was not you, you can ignore this email.',
    ].join('\n'),
  };
}

/** Tells a resident that they are in. */
export function requestApprovedEmail(
  to: string,
  appUrl: string,
  hoa: { readonly id: number; readonly name: string },
): EmailMessage {
  return {
    to,
    subject: `You are approved for ${hoa.name}`,
    text: [
      `${hoa.name} approved your request to join on HOA Hub.`,
      '',
      `Open it here: ${appUrl}${pageOf('/sign-in', hoa.id)}`,
    ].join('\n'),
  };
}

/** Tells a resident that they are not in. */
export function requestRejectedEmail(to: string, hoaName: string): EmailMessage {
  return {
    to,
    subject: `Your request to join ${hoaName}`,
    text: [
      `Your request to join ${hoaName} on HOA Hub was not approved.`,
      'If you think this is a mistake, contact your HOA. You can ask again through its join link.',
    ].join('\n'),
  };
}

/** Reminds an HOA Admin of requests nobody has answered. Names nobody: the page shows who they are. */
export function requestsWaitingEmail(
  to: string,
  appUrl: string,
  waiting: { readonly hoaId: number; readonly hoaName: string; readonly count: number },
): EmailMessage {
  const { hoaId, hoaName, count } = waiting;
  return {
    to,
    subject: `Join requests are waiting at ${hoaName}`,
    text: [
      count === 1
        ? `1 request to join ${hoaName} has been waiting for 3 days or more.`
        : `${String(count)} requests to join ${hoaName} have been waiting for 3 days or more.`,
      'A request expires after 30 days, and the person must then sign up again.',
      '',
      `Approve or reject them here: ${appUrl}${pageOf('/requests', hoaId)}`,
    ].join('\n'),
  };
}
