import type { EmailMessage } from '../email/email-sender.js';
import type { GateEventKind, RefusalReason } from './gate-pass.schema.js';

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

interface GateEventNews {
  readonly kind: GateEventKind;
  readonly at: Date;
  readonly timeZone: string;
  readonly visitorName: string;
  readonly lotName: string;
  readonly hoaName: string;
  readonly gateName: string;
  readonly reason: RefusalReason | null;
  readonly note: string | null;
}

/** Tells whoever made a pass what happened to their visitor at a gate. */
export function gateEventEmail(to: string, passLink: string, news: GateEventNews): EmailMessage {
  const { subject, lines } = wordsFor(news);
  return { to, subject, text: [...lines, '', 'See the pass:', passLink].join('\n') };
}

function wordsFor(news: GateEventNews): {
  readonly subject: string;
  readonly lines: readonly string[];
} {
  const { kind, visitorName, gateName, reason, note } = news;
  const place = `${news.lotName}, ${news.hoaName}`;
  const time = new Intl.DateTimeFormat('en', {
    timeZone: news.timeZone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
    .format(news.at)
    .replaceAll(/\s/g, ' ');
  if (kind === 'check_in') {
    return {
      subject: `Your visitor checked in at ${gateName}`,
      lines: [`${visitorName} checked in at ${gateName} for ${place}.`, '', time],
    };
  }
  if (kind === 'check_out') {
    return {
      subject: `Your visitor checked out at ${gateName}`,
      lines: [`${visitorName} checked out at ${gateName} after visiting ${place}.`, '', time],
    };
  }
  return {
    subject: `Your visitor was refused entry at ${gateName}`,
    lines: [
      `The guard at ${gateName} did not let ${visitorName} in for ${place}.`,
      '',
      reason === null || reason === 'other'
        ? `The guard wrote: ${note ?? 'no reason'}`
        : REFUSED_BECAUSE[reason],
      '',
      reason === 'too_many_people'
        ? 'You can raise the number of people on the pass. Then the guard can scan it again.'
        : 'The pass still works. The guard can scan it again when this is solved.',
    ],
  };
}
