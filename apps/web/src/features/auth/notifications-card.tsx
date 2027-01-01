import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useLocation } from 'react-router';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Group } from '../../components/group.tsx';
import { PageTop } from '../../components/page-top.ts';
import { Warning } from '../../components/slip.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { generalError } from '../../lib/form.ts';
import { deviceWord } from '../../lib/this-device.ts';
import account from './account.module.css';
import type { Me } from './auth-api.ts';
import styles from './notifications.module.css';
import { type PhoneNotifications, pushQuery, turnOnHere } from './push-api.ts';
import { firstPage } from './require-role.tsx';

/** One flag on this device, with nothing about the person in it (Decision 12). */
const NOT_NOW = 'hoa-hub.notifications-not-now';

/** What is worth knowing at once, of each group that the person can get. */
const TELLS = {
  visitors: 'your visitor is at the gate',
  payments: 'a payment is approved',
  announcements: 'your HOA posts news',
} as const;

/** Whether notifications can be on for someone: they are in an HOA that has the feature on. */
export function canHaveNotifications({ membership }: Me): boolean {
  return membership?.features.includes('phone_notifications') === true;
}

/**
 * Offers notifications once for each device, at the top of the first page
 * after sign-in. It also looks at each start whether the device still has
 * the key of the server (`pushQuery`), wherever the app was opened.
 */
export function AskAboutNotifications({
  me,
  children,
}: {
  readonly me: Me;
  readonly children: ReactNode;
}) {
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const turnOn = useMutation({
    mutationFn: turnOnHere,
    onSuccess: (isOn) => {
      if (isOn) {
        sayDone(
          `Notifications are on for this ${deviceWord()}. You can change this on your Account page.`,
        );
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: pushQuery.queryKey }),
  });
  const { data } = useQuery({ ...pushQuery, enabled: canHaveNotifications(me) });
  const [isAnswered, setIsAnswered] = useState(() => localStorage.getItem(NOT_NOW) !== null);
  const isAsking =
    canHaveNotifications(me) &&
    !isAnswered &&
    pathname === firstPage(me) &&
    // Once the phone has an answer, the switch on the Account page is the place. When the person
    // allowed it and it still did not work, the card stays, to say so and to try again.
    data !== undefined &&
    data !== null &&
    (data.device.permission === 'default' || turnOn.isError);
  return (
    <PageTop
      value={
        isAsking ? (
          <Card
            state={data}
            error={turnOn.error}
            busy={turnOn.isPending}
            onTurnOn={() => {
              turnOn.mutate(data.key);
            }}
            onNotNow={() => {
              localStorage.setItem(NOT_NOW, 'yes');
              setIsAnswered(true);
            }}
          />
        ) : null
      }
    >
      {children}
    </PageTop>
  );
}

function Card({
  state,
  error,
  busy,
  onTurnOn,
  onNotNow,
}: {
  readonly state: PhoneNotifications;
  readonly error: Error | null;
  readonly busy: boolean;
  readonly onTurnOn: () => void;
  readonly onNotNow: () => void;
}) {
  const warning = generalError(error, []);
  const news = state.groups.map(({ group }) => TELLS[group]);
  return (
    <div className={styles.card}>
      <Group title={`Notifications on this ${deviceWord()}`}>
        <div className={styles.ask}>
          {state.device.canShow === 'on_home_screen' ? (
            <HomeScreenSteps />
          ) : (
            <>
              <div className={styles.about}>
                <Bell />
                <p>Know right away when {orList(news)}.</p>
              </div>
              <p className={styles.small}>
                A locked screen shows what happened, never a name or an amount.
              </p>
              {warning === null ? null : <Warning>{warning}</Warning>}
              <Button busy={busy} onPress={onTurnOn}>
                Turn on notifications
              </Button>
            </>
          )}
          <Button kind="secondary" onPress={onNotNow}>
            Not now
          </Button>
        </div>
      </Group>
    </div>
  );
}

/** An iPhone only has notifications for an app on its Home Screen. */
export function HomeScreenSteps() {
  return (
    <>
      <div className={styles.about}>
        <Bell />
        <p>On an iPhone, notifications work once this app is on your Home Screen.</p>
      </div>
      <ol className={styles.steps}>
        <li>
          Press the <b>Share</b> button of Safari.
        </li>
        <li>
          Choose <b>Add to Home Screen</b>.
        </li>
      </ol>
      <p className={styles.small}>
        Then open the app from your Home Screen and sign in. It asks again there.
      </p>
    </>
  );
}

function Bell() {
  return (
    <span className={account.badge}>
      <TabIcon name="bell" />
    </span>
  );
}

/** `a, b, or c`. */
function orList(things: readonly string[]): string {
  const last = things.at(-1);
  if (last === undefined) {
    return 'there is news for you';
  }
  return things.length > 2 ? `${things.slice(0, -1).join(', ')}, or ${last}` : things.join(' or ');
}
