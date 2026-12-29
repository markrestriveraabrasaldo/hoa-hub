import type { EmailMessage } from '../email/email-sender.js';

/** Tells an admin that a guard tried too many codes that are of no pass. */
export function scansPausedEmail(
  to: string,
  { ownerName, gateName, guardName }: { ownerName: string; gateName: string; guardName: string },
): EmailMessage {
  return {
    to,
    subject: `Scanning was paused at ${gateName}`,
    text: [
      `${guardName} scanned or typed more than 10 wrong codes in 5 minutes at ${gateName}, ${ownerName}.`,
      '',
      'They can’t check passes for 5 minutes. After that it works again by itself.',
      '',
      'Someone may be guessing codes, so please ask them what happened.',
    ].join('\n'),
  };
}
