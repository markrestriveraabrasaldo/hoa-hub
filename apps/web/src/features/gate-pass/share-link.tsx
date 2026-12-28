import { useMutation } from '@tanstack/react-query';
import { Button } from '../../components/button.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { timesText } from './pass-times.ts';
import type { PassDetails } from './passes-api.ts';
import styles from './passes.module.css';

/** Hands the visitor's link to an app on the phone, or copies it where there is no such menu. */
export function ShareLink({ pass, link }: { readonly pass: PassDetails; readonly link: string }) {
  const share = useMutation({
    mutationFn: () => shareOrCopy(`Gate pass for ${pass.hoaName}, ${timesText(pass)}`, link),
  });
  return (
    <div className={styles.share}>
      <Button
        busy={share.isPending}
        onPress={() => {
          share.mutate();
        }}
      >
        Share link
      </Button>
      {share.data === 'copied' ? (
        <Confirmation>The link is copied. Paste it in a message to your visitor.</Confirmation>
      ) : null}
      {share.isError ? (
        <Warning>
          The link could not be shared. Open the preview and copy its address instead.
        </Warning>
      ) : null}
      <p className={styles.helper}>
        Send it by Messenger, Viber or SMS. The link shows the QR code and a map to your lot.
      </p>
      <a href={link} target="_blank" rel="noreferrer" className={styles.link}>
        Preview what the visitor sees
      </a>
    </div>
  );
}

async function shareOrCopy(text: string, url: string): Promise<'shared' | 'copied' | 'stopped'> {
  // Firefox on a computer has none, and no browser has it without HTTPS.
  const menu: Partial<Pick<Navigator, 'share'>> = navigator;
  if (menu.share === undefined) {
    await navigator.clipboard.writeText(url);
    return 'copied';
  }
  try {
    await navigator.share({ text, url });
    return 'shared';
  } catch (error) {
    // The person closed the menu, which is no problem.
    if (error instanceof DOMException && error.name === 'AbortError') {
      return 'stopped';
    }
    throw error;
  }
}
