import { pageOf } from '../auth/page-link.js';
import type { EmailMessage } from '../email/email-sender.js';
import type { RefusalReason } from './gate-pass.schema.js';
import type { PassNews } from './news.js';

const REFUSED_BECAUSE: Record<Exclude<RefusalReason, 'other'>, string> = {
  name_mismatch: 'The name on the ID did not match the name on the pass.',
  no_id: 'Not everyone had an ID to show.',
  too_many_people: 'There were more people than on the pass.',
  refused_id_check: 'The visitor did not want to show an ID.',
};

interface Around {
  /** The HOA or the estate. */
  readonly ownerName: string;
  readonly timeZone: string;
  readonly appUrl: string;
  /** Where the person sees their passes. */
  readonly passList: '/gate-passes' | '/passes';
  /** Empty for an estate. */
  readonly hoaId: number | null;
}

/** The email that goes with a notification in the app. */
export function newsEmail(to: string, news: PassNews, around: Around): EmailMessage {
  const { subject, lines } = wordsFor(news, around);
  const link = news.passId === null ? [] : ['', 'See the pass:', linkTo(news.passId, around)];
  return { to, subject, text: [...lines, ...link].join('\n') };
}

function linkTo(passId: number, { appUrl, passList, hoaId }: Around): string {
  return `${appUrl}${pageOf(`${passList}/${String(passId)}`, hoaId)}`;
}

function wordsFor(
  {
    kind,
    at,
    gate,
    guard,
    visitorName,
    lotName,
    startsAt,
    reason,
    note,
    rejectionReason,
  }: PassNews,
  { ownerName, timeZone }: Around,
): { readonly subject: string; readonly lines: readonly string[] } {
  const visitor = visitorName ?? 'Your visitor';
  const gateName = gate ?? 'the gate';
  const place = `${lotName ?? 'your lot'}, ${ownerName}`;
  switch (kind) {
    case 'scans_paused':
      return {
        subject: `Scanning was paused at ${gateName}`,
        lines: [
          `${guard ?? 'A guard'} scanned or typed more than 10 wrong codes in 5 minutes at ${gateName}, ${ownerName}.`,
          '',
          'They can’t check passes for 5 minutes. After that it works again by itself.',
          '',
          'Someone may be guessing codes, so please ask them what happened.',
        ],
      };
    case 'checked_in':
      return {
        subject: `Your visitor checked in at ${gateName}`,
        lines: [`${visitor} checked in at ${gateName} for ${place}.`, '', timeIn(timeZone, at)],
      };
    case 'checked_out':
      return {
        subject: `Your visitor checked out at ${gateName}`,
        lines: [
          `${visitor} checked out at ${gateName} after visiting ${place}.`,
          '',
          timeIn(timeZone, at),
        ],
      };
    case 'pass_approved':
      return {
        subject: 'Your gate pass was approved',
        lines: [
          `The pass of ${visitor} for ${place} was approved.`,
          ...(startsAt === null ? [] : ['', `It works from ${timeIn(timeZone, startsAt)}.`]),
          '',
          'You can now send them the link with the QR code.',
        ],
      };
    case 'pass_rejected':
      return {
        subject: 'Your gate pass was rejected',
        lines: [
          `The pass of ${visitor} for ${place} was rejected, so it can’t be used.`,
          '',
          `Reason: ${rejectionReason ?? 'none given'}`,
        ],
      };
    case 'pass_not_approved':
      return {
        subject: 'Your gate pass was not approved in time',
        lines: [
          `Nobody approved the pass of ${visitor} for ${place} before it started, so it can’t be used.`,
          '',
          'If they are still coming, make a new pass and ask your HOA Admin to approve it.',
        ],
      };
    case 'entry_refused':
    default:
      return {
        subject: `Your visitor was refused entry at ${gateName}`,
        lines: [
          `The guard at ${gateName} did not let ${visitor} in for ${place}.`,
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
}

/** `Dec 11, 2:14 PM`. */
function timeIn(timeZone: string, at: Date): string {
  return new Intl.DateTimeFormat('en', {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
    .format(at)
    .replaceAll(/\s/g, ' ');
}
