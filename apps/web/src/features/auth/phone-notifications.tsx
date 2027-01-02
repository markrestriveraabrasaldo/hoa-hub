import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { ButtonLink } from '../../components/button.tsx';
import { Group } from '../../components/group.tsx';
import { Row, RowButton, Rows } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { Switch } from '../../components/switch.tsx';
import { type IconName, TabIcon } from '../../components/tab-icon.tsx';
import { generalError } from '../../lib/form.ts';
import { appleName, isInstalledApp } from '../../lib/home-screen.ts';
import { deviceWord } from '../../lib/this-device.ts';
import account from './account.module.css';
import { HOME_SCREEN_PAGE } from './home-screen-guide.tsx';
import styles from './notifications.module.css';
import {
  type PhoneNotifications as State,
  pushQuery,
  type PushGroup,
  switchGroup,
  turnOffEverywhere,
  turnOffHere,
  turnOnHere,
} from './push-api.ts';

interface AboutGroup {
  readonly title: string;
  readonly line: string;
  readonly icon: IconName;
}
const GROUPS: Readonly<Record<PushGroup, AboutGroup>> = {
  visitors: {
    title: 'Visitors and passes',
    line: 'A visitor at the gate, a pass approved',
    icon: 'pass',
  },
  payments: {
    title: 'Payments and bills',
    line: 'A payment decided, an overdue bill',
    icon: 'bill',
  },
  announcements: { title: 'Announcements', line: 'New posts of your HOA', icon: 'megaphone' },
};
/** An admin is told about the visitors they made a pass for, and about the gates. */
const ADMIN_LINE = 'A visitor at the gate, scanning paused';

/**
 * The switches of the person's notifications, on the Account page
 * (add-phone-notifications, Decision 13): this device, and what to tell them
 * about on all their devices. Nobody else is shown any of it.
 */
export function PhoneNotifications({ isAdmin }: { readonly isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const { data: state } = useQuery(pushQuery);
  const [isAsking, setIsAsking] = useState(false);
  const change = useMutation({
    // One at a time, whichever it is, so that one warning is enough.
    mutationFn: (what: () => Promise<unknown>) => what(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: pushQuery.queryKey }),
  });
  if (state === undefined || state === null) {
    // This device cannot show them, or it is not known yet. The page does not wait for it.
    return null;
  }
  const { key, isThisOn, devices, groups, device } = state;
  const warning = generalError(change.error, []);
  const isBusy = change.isPending;
  // Choices would change nothing while no device of the person can tell them anything.
  const hasNowhere = devices === 0 && (device.canShow !== 'yes' || device.permission === 'denied');

  return (
    <Group title="Notifications">
      <ThisDevice
        state={state}
        busy={isBusy}
        onSwitch={() => {
          change.mutate(isThisOn ? turnOffHere : () => turnOnHere(key));
        }}
      />
      {groups.length === 0 || hasNowhere ? null : (
        <>
          <p className={styles.what}>What to tell you about</p>
          <Rows label="What to tell you about">
            {groups.map(({ group, isOn }) => {
              const { title, line, icon } = GROUPS[group];
              return (
                <Row
                  key={group}
                  title={title}
                  line={
                    !isOn
                      ? 'Off on all your devices'
                      : isAdmin && group === 'visitors'
                        ? ADMIN_LINE
                        : line
                  }
                  start={<Badge icon={icon} isOn={isOn} />}
                  end={
                    <Switch
                      label={title}
                      isOn={isOn}
                      busy={isBusy}
                      onSwitch={() => {
                        change.mutate(() => switchGroup({ group, isOn: !isOn }));
                      }}
                    />
                  }
                />
              );
            })}
          </Rows>
        </>
      )}
      {devices === 0 ? null : (
        <Rows label="All your devices">
          <Row
            title="Turn off everywhere"
            line={`On for ${String(devices)} of your devices`}
            start={<Badge icon="bell_off" isOn />}
            end={
              <RowButton
                label="Turn off everywhere"
                isOpen={isAsking}
                onPress={() => {
                  setIsAsking(!isAsking);
                }}
              />
            }
            below={
              isAsking ? (
                <AskFirst
                  question="Turn off notifications on all your devices?"
                  yes="Turn off"
                  busy={isBusy}
                  onYes={() => {
                    change.mutate(turnOffEverywhere, {
                      onSuccess: () => {
                        setIsAsking(false);
                      },
                    });
                  }}
                  onNo={() => {
                    setIsAsking(false);
                  }}
                >
                  <p className={styles.small}>
                    Also on a phone you no longer have. You can turn them on again on each device.
                  </p>
                </AskFirst>
              ) : undefined
            }
          />
        </Rows>
      )}
      {warning === null ? null : (
        <div className={styles.slip}>
          <Warning>{warning}</Warning>
        </div>
      )}
    </Group>
  );
}

function ThisDevice({
  state: { device, isThisOn },
  busy,
  onSwitch,
}: {
  readonly state: State;
  readonly busy: boolean;
  readonly onSwitch: () => void;
}) {
  const word = deviceWord();
  if (device.canShow === 'on_home_screen') {
    return (
      <div className={styles.ask}>
        <Warning word={`Not on this ${appleName()} yet`}>
          You get no notifications until this app is on your Home Screen.
        </Warning>
        <ButtonLink to={HOME_SCREEN_PAGE}>Show me how</ButtonLink>
      </div>
    );
  }
  if (device.permission === 'denied') {
    return (
      <>
        <Rows label="This device">
          <Row
            title={`This ${word}`}
            line={`Blocked in the settings of this ${word}`}
            start={<Badge icon="bell_off" isOn={false} />}
          />
        </Rows>
        <div className={styles.slip}>
          <Warning word="Blocked">
            This {word} does not allow notifications from this app.{' '}
            {isInstalledApp() && word === 'phone'
              ? 'To allow them, open the Settings of the phone, then Notifications, choose this app and turn them on.'
              : 'To allow them, press the icon beside the address at the top of your browser, open the settings of this site, and allow Notifications.'}
          </Warning>
        </div>
      </>
    );
  }
  return (
    <Rows label="This device">
      <Row
        title={`This ${word}`}
        line={isThisOn ? 'Notifications are on' : 'Notifications are off'}
        start={<Badge icon={isThisOn ? 'bell' : 'bell_off'} isOn={isThisOn} />}
        end={
          <Switch
            label={`Notifications on this ${word}`}
            isOn={isThisOn}
            busy={busy}
            onSwitch={onSwitch}
          />
        }
      />
    </Rows>
  );
}

function Badge({ icon, isOn }: { readonly icon: IconName; readonly isOn: boolean }) {
  return (
    <span className={isOn ? account.badge : `${account.badge} ${account.empty}`}>
      <TabIcon name={icon} />
    </span>
  );
}
