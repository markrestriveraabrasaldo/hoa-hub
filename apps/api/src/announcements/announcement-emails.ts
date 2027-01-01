import { pageOf } from '../auth/page-link.js';
import type { EmailMessage } from '../email/email-sender.js';

/** How much of the text an email carries. The rest is in the app. */
const START_LENGTH = 300;

/**
 * The email of an Important announcement (add-announcements, "Important
 * announcements"): the title, the start of the text and a link into the app.
 * Never the photo. Its last lines stop these emails, and the two headers let
 * the button of an email program do the same with one click.
 */
export function announcementEmail(
  to: string,
  post: { readonly id: number; readonly title: string; readonly text: string },
  {
    hoaId,
    hoaName,
    appUrl,
    stopToken,
  }: { hoaId: number; hoaName: string; appUrl: string; stopToken: string },
): EmailMessage {
  // By whole characters, so an emoji at the cut is not halved.
  const characters = Array.from(post.text);
  const start =
    characters.length > START_LENGTH
      ? `${characters.slice(0, START_LENGTH).join('').trimEnd()} …`
      : post.text;
  return {
    to,
    subject: `${hoaName}: ${post.title}`,
    text: [
      `An important announcement from ${hoaName}:`,
      '',
      post.title,
      '',
      start,
      '',
      'Read all of it in the app:',
      `${appUrl}${pageOf(`/announcements/${String(post.id)}`, hoaId)}`,
      '',
      'You get this email because your HOA marked this announcement Important. To stop these emails:',
      // After the `#`, so the token never reaches a server log (SEC-7).
      `${appUrl}/stop-emails#${stopToken}`,
    ].join('\n'),
    headers: {
      // An email program sends its one-click request here. It cannot send what is after a `#`.
      'List-Unsubscribe': `<${appUrl}/api/announcement-emails/stop/${stopToken}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}
