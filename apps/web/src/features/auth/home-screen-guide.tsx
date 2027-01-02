import { type ReactNode, useEffect, useRef } from 'react';
import { Navigate } from 'react-router';
import { BackLink } from '../../components/back-link.tsx';
import { Button } from '../../components/button.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { appleName, findShareButton, type ShareButton } from '../../lib/home-screen.ts';
import asking from './ask-page.module.css';
import styles from './home-screen-guide.module.css';

/** The steps on their own, from the Account page. */
export const HOME_SCREEN_PAGE = '/account/home-screen';

interface Step {
  readonly says: ReactNode;
  /** How the button looks that the step is about. */
  readonly look: ReactNode;
}

const ADD: Step = {
  says: (
    <>
      Leave <b>Open as Web App</b> on, then press <b>Add</b>
    </>
  ),
  look: <span className={styles.switch} />,
};
// The words on the buttons are those of the iPhone.
const STEPS: Readonly<Record<ShareButton, readonly Step[]>> = {
  behind_dots: [
    {
      says: (
        <>
          Press <b>•••</b> at the bottom, then <b>Share</b>
        </>
      ),
      look: <TabIcon name="more" />,
    },
    {
      says: (
        <>
          Press <b>View More</b>, then <b>Add to Home Screen</b>
        </>
      ),
      look: <TabIcon name="plus" />,
    },
    ADD,
  ],
  bottom: [
    {
      says: (
        <>
          Press the <b>Share</b> button at the bottom
        </>
      ),
      look: <TabIcon name="share" />,
    },
    {
      says: (
        <>
          Scroll down and press <b>Add to Home Screen</b>
        </>
      ),
      look: <TabIcon name="plus" />,
    },
    {
      says: (
        <>
          Press <b>Add</b> at the top
        </>
      ),
      look: 'Add',
    },
  ],
  top: [
    {
      says: (
        <>
          Press the <b>Share</b> button beside the address
        </>
      ),
      look: <TabIcon name="share" />,
    },
    {
      says: (
        <>
          Press <b>Add to Home Screen</b>. It can be under <b>View More</b>
        </>
      ),
      look: <TabIcon name="plus" />,
    },
    {
      says: (
        <>
          Press <b>Add</b>. Leave <b>Open as Web App</b> on, if you see it
        </>
      ),
      look: <span className={styles.switch} />,
    },
  ],
};

/** Where to press on this iPhone or iPad, with an arrow to the button of the browser that comes first. */
export function HomeScreenGuide({
  share,
  children,
}: {
  readonly share: ShareButton;
  /** The way out, for someone who does not want to do it now. */
  readonly children: ReactNode;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);
  return (
    <main className={share === 'top' ? `${styles.page} ${styles.top}` : styles.page}>
      <title>Add to your Home Screen · HOA Hub</title>
      <p className={styles.label}>On this {appleName()}</p>
      <h1 ref={title} tabIndex={-1} className={asking.title}>
        Add it in three steps
      </h1>
      <ol className={styles.steps}>
        {STEPS[share].map(({ says, look }, index) => (
          // The steps of one phone never change places.
          <li key={index}>
            <span aria-hidden="true" className={styles.number}>
              {index + 1}
            </span>
            <span>{says}</span>
            <span aria-hidden="true" className={styles.look}>
              {look}
            </span>
          </li>
        ))}
      </ol>
      {share === 'behind_dots' ? (
        <p className={styles.after}>If you see a Share button instead of •••, press that.</p>
      ) : null}
      <p className={styles.after}>
        Then open the app from its new icon and sign in there. It asks about notifications right
        away.
      </p>
      <div className={styles.later}>{children}</div>
      <div aria-hidden="true" className={`${styles.arrow} ${styles[share]}`}>
        <span>Start here</span>
        <svg width="30" height="34" viewBox="0 0 30 34">
          <path d="M15 3v27M5 20l10 10 10-10" />
        </svg>
      </div>
    </main>
  );
}

/** The words of "Not now" under the steps. */
export function NotNow({ onPress }: { readonly onPress: () => void }) {
  return (
    <Button kind="quiet" onPress={onPress}>
      Not now
    </Button>
  );
}

/** Nothing to add on any other device, or in the app itself. */
export function HomeScreenPage() {
  const share = findShareButton();
  return share === null ? (
    <Navigate to="/account" replace />
  ) : (
    <HomeScreenGuide share={share}>
      <BackLink to="/account" name="your account" />
    </HomeScreenGuide>
  );
}
