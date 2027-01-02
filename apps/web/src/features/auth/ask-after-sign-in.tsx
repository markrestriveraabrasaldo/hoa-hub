import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useLocation } from 'react-router';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Screen } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { type IconName, TabIcon } from '../../components/tab-icon.tsx';
import { Waiting } from '../../components/waiting.tsx';
import { generalError } from '../../lib/form.ts';
import {
  addByButton,
  appleName,
  canAddByButton,
  findShareButton,
  saidNotNow,
  sayNotNow,
  type ShareButton,
} from '../../lib/home-screen.ts';
import { canAskPhone, canShowNotifications, deviceWord } from '../../lib/this-device.ts';
import account from './account.module.css';
import styles from './ask-page.module.css';
import type { Me } from './auth-api.ts';
import { HomeScreenGuide, NotNow } from './home-screen-guide.tsx';
import { PhonePicture } from './phone-picture.tsx';
import { type PushGroup, pushQuery, turnOnHere } from './push-api.ts';
import { firstPage } from './require-role.tsx';

/** One flag on this device, with nothing about the person in it (add-phone-notifications, Decision 12). */
const NO_NOTIFICATIONS = 'hoa-hub.notifications-not-now';

interface News {
  readonly icon: IconName;
  readonly says: string;
}
/** What is worth knowing at once, of each group that the person can get. */
const NEWS: Readonly<Record<PushGroup, News>> = {
  visitors: { icon: 'pass', says: 'your visitor is at the gate' },
  payments: { icon: 'bill', says: 'a payment is approved' },
  announcements: { icon: 'megaphone', says: 'your HOA posts news' },
};
/** A guard does not see a post for residents only. */
const GUARD_NEWS: News = { icon: 'megaphone', says: 'your HOA posts news for guards' };

/** Whether notifications can be on for someone: they are in an HOA that has the feature on. */
export function canHaveNotifications({ membership }: Me): boolean {
  return membership?.features.includes('phone_notifications') === true;
}

type Question = 'guide' | 'notifications' | 'add_by_button';

/** What this device can still do. Notifications come before the button of Android, because they work without it. */
function findQuestion(): Question | null {
  if (findShareButton() !== null && !canShowNotifications()) {
    return saidNotNow() ? null : 'guide';
  }
  if (canAskPhone() && localStorage.getItem(NO_NOTIFICATIONS) === null) {
    return 'notifications';
  }
  return canAddByButton() && !saidNotNow() ? 'add_by_button' : null;
}

/**
 * Asks one thing in place of the first page after sign-in
 * (add-home-screen-guide): to put the app on the Home Screen, or to turn
 * notifications on. Never on another page, and never two in one visit. It also
 * looks at each start whether the device still has the key of the server
 * (`pushQuery`), wherever the app was opened.
 */
export function AskAfterSignIn({
  me,
  hasAsked,
  onAsked,
  children,
}: {
  readonly me: Me;
  /** In this visit. */
  readonly hasAsked: boolean;
  readonly onAsked: () => void;
  readonly children: ReactNode;
}) {
  const { pathname } = useLocation();
  const isOn = canHaveNotifications(me);
  const { data, isPending, failureCount } = useQuery({ ...pushQuery, enabled: isOn });
  const isFirst = isOn && pathname === firstPage(me);
  const [wasFirst, setWasFirst] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  // Only on the way in, so that no page is taken away from someone who uses it.
  if (isFirst !== wasFirst) {
    setWasFirst(isFirst);
    setQuestion(isFirst && !hasAsked ? findQuestion() : null);
  }
  const finish = (): void => {
    setQuestion(null);
    onAsked();
  };

  if (question === null) {
    return children;
  }
  if (isPending && failureCount === 0) {
    return (
      <Screen title="HOA Hub">
        <Waiting />
      </Screen>
    );
  }
  if (data === undefined || data === null || data.groups.length === 0) {
    // The server did not say, or there is nothing to tell this person.
    return children;
  }
  const isGuard = me.membership?.role === 'security';
  const news = data.groups.map(({ group }) =>
    isGuard && group === 'announcements' ? GUARD_NEWS : NEWS[group],
  );
  if (question === 'notifications') {
    return <AskForNotifications serverKey={data.key} news={news} onDone={finish} />;
  }
  const share = question === 'guide' ? findShareButton() : null;
  return share === null ? (
    <OfferButton onDone={finish} />
  ) : (
    <ShowWhere share={share} news={news} onDone={finish} />
  );
}

/** A page of its own that asks one thing. */
function AskPage({
  title,
  picture,
  buttons,
  children,
}: {
  readonly title: string;
  readonly picture: 'home_screen' | 'notification';
  readonly buttons: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <title>{`${title} · HOA Hub`}</title>
      <PhonePicture shows={picture} />
      <h1 className={styles.title}>{title}</h1>
      <div className={styles.text}>{children}</div>
      <div className={styles.buttons}>{buttons}</div>
    </main>
  );
}

const ON_HOME_SCREEN = 'Put this app on your Home Screen';

/** For an iPhone or an iPad, which shows no notifications otherwise. First why, then where to press. */
function ShowWhere({
  share,
  news,
  onDone,
}: {
  readonly share: ShareButton;
  readonly news: readonly News[];
  readonly onDone: () => void;
}) {
  const [isShown, setIsShown] = useState(false);
  const notNow = (): void => {
    sayNotNow();
    onDone();
  };
  if (isShown) {
    return (
      <HomeScreenGuide share={share}>
        <NotNow onPress={notNow} />
      </HomeScreenGuide>
    );
  }
  return (
    <AskPage
      title={ON_HOME_SCREEN}
      picture="home_screen"
      buttons={
        <>
          <Button
            onPress={() => {
              setIsShown(true);
            }}
          >
            Show me how
          </Button>
          <Button kind="secondary" onPress={notNow}>
            Not now
          </Button>
        </>
      }
    >
      <p>It opens with one press, like your other apps. Adding it takes three short steps.</p>
      <Warning word="Without it, no notifications">
        An {appleName()} only shows them for an app on the Home Screen. You won’t be told when{' '}
        {orList(news.map(({ says }) => says))}.
      </Warning>
    </AskPage>
  );
}

/** For Android, where the phone adds the app after one press. No warning: notifications work without it. */
function OfferButton({ onDone }: { readonly onDone: () => void }) {
  const sayDone = useSayDone();
  const add = useMutation({
    mutationFn: addByButton,
    onSuccess: (isAdded) => {
      if (isAdded) {
        sayDone('The app is on your Home Screen. Next time, open it from there.');
      } else {
        sayNotNow();
      }
      onDone();
    },
  });
  return (
    <AskPage
      title={ON_HOME_SCREEN}
      picture="home_screen"
      buttons={
        <>
          <Button
            busy={add.isPending}
            onPress={() => {
              add.mutate();
            }}
          >
            Add to Home Screen
          </Button>
          <Button
            kind="secondary"
            onPress={() => {
              sayNotNow();
              onDone();
            }}
          >
            Not now
          </Button>
        </>
      }
    >
      <p>It opens with one press, like your other apps, without the address bar.</p>
      <p className={styles.small}>It takes almost no space, and you can remove it at any time.</p>
    </AskPage>
  );
}

function AskForNotifications({
  serverKey,
  news,
  onDone,
}: {
  readonly serverKey: string;
  readonly news: readonly News[];
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const word = deviceWord();
  const turnOn = useMutation({
    mutationFn: () => turnOnHere(serverKey),
    onSuccess: (isOn) => {
      if (isOn) {
        sayDone(`Notifications are on for this ${word}. You can change this on your Account page.`);
      }
      // Someone who closed the question of the phone without an answer can still press the button.
      if (isOn || !canAskPhone()) {
        onDone();
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: pushQuery.queryKey }),
  });
  // When the person allowed it and it still did not work, the page stays, to say so and to try again.
  const warning = generalError(turnOn.error, []);
  return (
    <AskPage
      title="Know right away"
      picture="notification"
      buttons={
        <>
          {warning === null ? null : <Warning>{warning}</Warning>}
          <Button
            busy={turnOn.isPending}
            onPress={() => {
              turnOn.mutate();
            }}
          >
            Turn on notifications
          </Button>
          <Button
            kind="secondary"
            onPress={() => {
              localStorage.setItem(NO_NOTIFICATIONS, 'yes');
              onDone();
            }}
          >
            Not now
          </Button>
        </>
      }
    >
      <p>This {word} can tell you, also when the app is closed:</p>
      <ul className={styles.news}>
        {news.map(({ icon, says }) => (
          <li key={says}>
            <span className={account.badge}>
              <TabIcon name={icon} />
            </span>
            {sentence(says)}
          </li>
        ))}
      </ul>
      <p className={styles.small}>
        A locked screen shows what happened, never a name or an amount.
      </p>
    </AskPage>
  );
}

const sentence = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** `a, b, or c`. */
function orList(things: readonly string[]): string {
  const last = things.at(-1);
  return things.length > 2
    ? `${things.slice(0, -1).join(', ')}, or ${last ?? ''}`
    : things.join(' or ');
}
