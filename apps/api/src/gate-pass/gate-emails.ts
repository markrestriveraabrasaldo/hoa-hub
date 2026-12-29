import type { EmailMessage } from '../email/email-sender.js';
import type { RefusalReason } from './gate-pass.schema.js';

const REFUSED_BECAUSE: Record<Exclude<RefusalReason, 'other'>, string> = {
  name_mismatch: 'The name on the ID did not match the name on the pass.',
  no_id: 'Not everyone had an ID to show.',
  too_many_people: 'There were more people than on the pass.',
  refused_id_check: 'The visitor did not want to show an ID.',
};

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

/** Tells whoever made a pass that the guard sent their visitor away, and why. */
export function entryRefusedEmail(
  to: string,
  passLink: string,
  {
    visitorName,
    lotName,
    hoaName,
    gateName,
    reason,
    note,
  }: {
    visitorName: string;
    lotName: string;
    hoaName: string;
    gateName: string;
    reason: RefusalReason | null;
    note: string | null;
  },
): EmailMessage {
  return {
    to,
    subject: `Your visitor was refused entry at ${gateName}`,
    text: [
      `The guard at ${gateName} did not let ${visitorName} in for ${lotName}, ${hoaName}.`,
      '',
      reason === null || reason === 'other'
        ? `The guard wrote: ${note ?? 'no reason'}`
        : REFUSED_BECAUSE[reason],
      '',
      reason === 'too_many_people'
        ? 'You can raise the number of people on the pass. Then the guard can scan it again.'
        : 'The pass still works. The guard can scan it again when this is solved.',
      '',
      'See the pass:',
      passLink,
    ].join('\n'),
  };
}
