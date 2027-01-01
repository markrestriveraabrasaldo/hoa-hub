import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { Button } from '../components/button.tsx';
import { DeskPage } from '../components/desk.tsx';
import { IndexTabs } from '../components/tabs.tsx';
import { InviteList, NEW_INVITE, useInviteCount } from '../features/auth/invite-list.tsx';
import { Staff } from '../features/auth/staff.tsx';
import { hasFeature, meQuery } from '../features/auth/use-me.ts';
import { GateList, useGuardPlaces } from '../features/gate-pass/gate-list.tsx';
import { useOpened } from '../hooks/use-opened.ts';
import styles from '../features/auth/auth.module.css';

type Part = 'gates' | 'people' | 'invites';

/** The gates of an HOA or an estate, the people who work for it, and who is invited. */
export function GuardsAndGatesPage({ part }: { readonly part: Part }) {
  // What is open belongs to one tab.
  return <OnePart key={part} part={part} />;
}

function OnePart({ part }: { readonly part: Part }) {
  const { data: me } = useQuery(meQuery);
  const isEstate = me?.estate?.role === 'estate_admin';
  // Without gate passes there are no gates and no guards: what is left is who the HOA Admins are.
  const hasGates = hasFeature(me, 'gate_passes');
  const gate = useOpened<number | 'new'>();
  const person = useOpened<number | 'invite'>();
  const invite = useOpened<string>();
  const places = useGuardPlaces(hasGates);
  const inviteCount = useInviteCount();
  const add = {
    gates: {
      label: 'Add gate',
      show: (button: HTMLButtonElement) => {
        gate.show('new', button);
      },
    },
    people: {
      label: 'Invite',
      show: (button: HTMLButtonElement) => {
        person.show('invite', button);
      },
    },
    invites: {
      label: 'Invite',
      show: (button: HTMLButtonElement) => {
        invite.show(NEW_INVITE, button);
      },
    },
  }[part];

  if (part === 'gates' && !hasGates) {
    return <Navigate to="/guards-and-admins/people" replace />;
  }
  const title = isEstate ? 'Gates and guards' : hasGates ? 'Guards and gates' : 'HOA Admins';
  return (
    <DeskPage
      title={title}
      summary={
        isEstate
          ? 'Outer gates and gates shared by several HOAs'
          : hasGates
            ? 'What each gate covers, and who works there'
            : 'Who runs your HOA in the app'
      }
      action={
        <div className={styles.actions}>
          <Button onPress={add.show}>{add.label}</Button>
        </div>
      }
    >
      <IndexTabs
        label={title}
        tabs={[
          ...(hasGates ? [{ to: '/guards-and-admins', label: 'Gates' }] : []),
          { to: '/guards-and-admins/people', label: 'People' },
          { to: '/guards-and-admins/invites', label: 'Invites', count: inviteCount },
        ]}
      />
      {part === 'gates' ? <GateList isEstate={isEstate} opened={gate} /> : null}
      {part === 'people' ? (
        <Staff isEstate={isEstate} hasGuards={hasGates} opened={person} places={places} />
      ) : null}
      {part === 'invites' ? (
        <InviteList isEstate={isEstate} hasGuards={hasGates} opened={invite} />
      ) : null}
    </DeskPage>
  );
}
