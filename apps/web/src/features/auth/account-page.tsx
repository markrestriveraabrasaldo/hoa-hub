import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { DeskPage } from '../../components/desk.tsx';
import { DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Group } from '../../components/group.tsx';
import { IdCard } from '../../components/id-card.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders, Row, RowButton, Rows } from '../../components/rows.tsx';
import { Screen } from '../../components/screen.tsx';
import { SmallPrint } from '../../components/small-print.tsx';
import { Note } from '../../components/slip.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import styles from './account.module.css';
import type { Me, OwnAccount } from './auth-api.ts';
import { codeStatusQuery } from './code-api.ts';
import { CodeDrawer, codesLeftText, TurnOffDrawer } from './code-drawer.tsx';
import { AnnouncementEmails } from './announcement-emails.tsx';
import { OfficeDrawer, OfficeRow } from './hoa-office.tsx';
import { ROLE_NAMES } from './invite-rows.tsx';
import { fetchOwnDetails, fetchOwnGates } from './member-api.ts';
import { canHaveNotifications } from './notifications-card.tsx';
import { PasswordDrawer } from './password-drawer.tsx';
import { PhoneNotifications } from './phone-notifications.tsx';
import { placeOf } from './person-text.ts';
import { SignOutButton } from './sign-out-button.tsx';
import { hasFeature, meQuery, needsSignInCode, ownAccountQuery } from './use-me.ts';

/** Who is signed in, and how: on a phone screen for a member or a guard, at the desk for the others. */
export function AccountPage() {
  const { data: me } = useQuery(meQuery);
  const role = me?.membership?.role ?? me?.estate?.role;
  if (me === undefined || (role === undefined && !me.isProductOwner)) {
    return <Navigate to="/" replace />;
  }
  if (role === 'hoa_member' || role === 'security') {
    return (
      <Screen title="Account">
        <Account me={me}>
          <Note>
            {me.membership === null
              ? 'Your estate’s admins can see your name, email and mobile, but not how you sign in. If something is wrong, tell your Estate Admin.'
              : 'Your HOA’s admins can see your name, email and mobile, but not how you sign in. When support looks, it is recorded. If something is wrong, tell your HOA Admin.'}
          </Note>
          <SignOutButton />
          <SmallPrint />
        </Account>
      </Screen>
    );
  }
  return (
    <DeskPage title="Account" summary="Who you are signed in as">
      <Account me={me}>
        <div className={styles.phoneOnly}>
          <SignOutButton />
        </div>
        <SmallPrint />
      </Account>
    </DeskPage>
  );
}

function Account({ me, children }: { readonly me: Me; readonly children: ReactNode }) {
  const account = useQuery(ownAccountQuery);
  const opened = useOpened<'password' | 'office' | 'code' | 'help'>();
  const isOpen = opened.item === 'password';
  const hasCode = needsSignInCode(me);
  const code = useQuery({ ...codeStatusQuery, enabled: hasCode });

  return (
    <WithDrawer
      beside={
        opened.item === 'office' ? (
          <OfficeDrawer onClose={opened.close} />
        ) : opened.item === 'code' ? (
          <CodeDrawer onClose={opened.close} />
        ) : opened.item === 'help' ? (
          <TurnOffDrawer onClose={opened.close} />
        ) : account.data === undefined ? null : isOpen ? (
          <PasswordDrawer account={account.data} onClose={opened.close} />
        ) : (
          <DrawerHint>
            {account.data.signsInWith.password
              ? 'Press Password to change it.'
              : 'Press Password to add one.'}
          </DrawerHint>
        )
      }
    >
      <Loaded query={account}>
        {(own) => (
          <>
            <OwnCard me={me} account={own} />
            {me.membership === null || me.membership.role === 'hoa_admin' ? null : (
              <OfficeRow
                title="Need help?"
                isOpen={opened.item === 'office'}
                onOpen={(button) => {
                  opened.show('office', button);
                }}
              />
            )}
            <Group title="How you sign in">
              <Rows label="How you sign in">
                <Row
                  title="Google"
                  line={
                    own.signsInWith.google ? own.email : `Not used yet. It works with ${own.email}.`
                  }
                  start={<Way icon="google" isOn={own.signsInWith.google} />}
                  end={own.signsInWith.google ? <On /> : undefined}
                />
                <Row
                  title="Password"
                  line={
                    own.signsInWith.password ? 'Press to change it' : 'Not set. Press to add one.'
                  }
                  start={<Way icon="key" isOn={own.signsInWith.password} />}
                  isPicked={isOpen}
                  end={
                    <>
                      {own.signsInWith.password ? <On /> : null}
                      <RowButton
                        label={own.signsInWith.password ? 'Change your password' : 'Add a password'}
                        isOpen={isOpen}
                        onPress={(button) => {
                          opened.show('password', button);
                        }}
                      />
                    </>
                  }
                />
                {hasCode ? (
                  <Row
                    title="Sign-in code"
                    line={
                      code.data === undefined
                        ? 'From your authenticator app'
                        : codesLeftText(code.data.backupCodesLeft)
                    }
                    start={<Way icon="lock" isOn={code.data?.isOn === true} />}
                    isPicked={opened.item === 'code'}
                    end={
                      <>
                        {code.data?.isOn === true ? <On /> : null}
                        <RowButton
                          label="Change your sign-in code"
                          isOpen={opened.item === 'code'}
                          onPress={(button) => {
                            opened.show('code', button);
                          }}
                        />
                      </>
                    }
                  />
                ) : null}
              </Rows>
            </Group>
            {canHaveNotifications(me) ? (
              <PhoneNotifications isAdmin={me.membership?.role === 'hoa_admin'} />
            ) : null}
            {me.membership !== null && hasFeature(me, 'announcements') ? (
              <AnnouncementEmails />
            ) : null}
            {me.isProductOwner ? (
              <Group title="Help an admin">
                <Rows label="Help an admin">
                  <Row
                    title="An admin lost their phone"
                    line="Turn off their sign-in code"
                    start={<Way icon="phone" isOn />}
                    isPicked={opened.item === 'help'}
                    end={
                      <RowButton
                        label="Turn off the sign-in code of an admin"
                        isOpen={opened.item === 'help'}
                        onPress={(button) => {
                          opened.show('help', button);
                        }}
                      />
                    }
                  />
                </Rows>
              </Group>
            ) : null}
            <div className={styles.facts}>
              <Leaders
                items={[whereOf(me), { label: 'Mobile number', value: own.phone ?? 'None' }]}
              />
            </div>
          </>
        )}
      </Loaded>
      {children}
    </WithDrawer>
  );
}

/** The card someone would wear: a resident's says where they live, and a guard's which gates they work at. */
function OwnCard({ me, account }: { readonly me: Me; readonly account: OwnAccount }) {
  const role = me.membership?.role ?? me.estate?.role;
  const home = useQuery({
    queryKey: ['own-details'],
    queryFn: ({ signal }) => fetchOwnDetails(signal),
    enabled: role === 'hoa_member',
  });
  const gates = useQuery({
    queryKey: ['own-gates'],
    queryFn: ({ signal }) => fetchOwnGates(signal),
    enabled: role === 'security',
  });
  const card = (line: string) => (
    <IdCard name={account.name} line={line} contact={[account.email]} />
  );

  if (role === undefined) {
    return card('Product Owner');
  }
  if (role === 'hoa_member') {
    return <Loaded query={home}>{(person) => card(placeOf(person))}</Loaded>;
  }
  return card([ROLE_NAMES[role], ...(gates.data ?? [])].join(' · '));
}

function whereOf({ membership, estate }: Me): { label: string; value: string } {
  if (membership !== null) {
    return { label: 'HOA', value: membership.hoaName };
  }
  return estate === null
    ? { label: 'Role', value: 'Product Owner' }
    : { label: 'Estate', value: estate.estateName };
}

function Way({
  icon,
  isOn,
}: {
  readonly icon: 'google' | 'key' | 'lock' | 'phone';
  readonly isOn: boolean;
}) {
  return (
    <span className={isOn ? styles.badge : `${styles.badge} ${styles.empty}`}>
      <TabIcon name={icon} />
    </span>
  );
}

function On() {
  return <span className={styles.on}>On</span>;
}
