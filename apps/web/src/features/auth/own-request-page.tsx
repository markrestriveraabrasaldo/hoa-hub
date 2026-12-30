import { useQuery } from '@tanstack/react-query';
import { WithDrawer } from '../../components/drawer.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders, Stamp } from '../../components/rows.tsx';
import { Screen } from '../../components/screen.tsx';
import { Note } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import styles from './auth.module.css';
import { OfficeDrawer, OfficeRow } from './hoa-office.tsx';
import { fetchOwnRequest, RESIDENCY_NAMES } from './member-api.ts';
import { SignOutButton } from './sign-out-button.tsx';

const DATE = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

/** All that someone sees while no HOA has let them in. */
export function OwnRequestPage() {
  const own = useQuery({
    queryKey: ['own-request'],
    queryFn: ({ signal }) => fetchOwnRequest(signal),
  });

  const office = useOpened<'office'>();

  return (
    <Screen title="Your request">
      <WithDrawer beside={office.item === null ? null : <OfficeDrawer onClose={office.close} />}>
        <Loaded query={own}>
          {(request) => {
            if (request === null) {
              return (
                <p className={styles.intro}>
                  You do not belong to an HOA here. Ask your HOA for its join link.
                </p>
              );
            }
            const { hoaName, lotName, residency, requestedAt, status } = request;
            if (status === 'rejected') {
              return (
                <StateMessage kind="refused" title="Not approved">
                  {hoaName} did not approve your request to join. If you think this is a mistake,
                  contact your HOA. You can ask again through its join link.
                </StateMessage>
              );
            }
            if (status === 'expired') {
              return (
                <StateMessage kind="refused" title="Your request expired">
                  Nobody at {hoaName} answered within 30 days. Open your HOA’s join link again to
                  sign up once more.
                </StateMessage>
              );
            }
            return (
              <>
                <StateMessage kind="waiting" title="Waiting for your HOA to approve you">
                  An HOA Admin of {hoaName} will check your request against the lot list. We’ll
                  email you as soon as you’re approved.
                </StateMessage>
                <Leaders
                  items={[
                    { label: 'Lot', value: lotName },
                    { label: 'You are the', value: RESIDENCY_NAMES[residency] },
                    { label: 'Requested', value: DATE.format(requestedAt) },
                    { label: 'Status', value: <Stamp kind="waiting">Pending</Stamp> },
                  ]}
                />
                <Note>
                  Requests that aren’t answered expire after 30 days. Your HOA’s admins get a
                  reminder after 3 days.
                </Note>
              </>
            );
          }}
        </Loaded>
        <OfficeRow
          title={own.data?.status === 'pending' ? 'Taking too long?' : 'Need help?'}
          isOpen={office.item !== null}
          onOpen={(button) => {
            office.show('office', button);
          }}
        />
        <SignOutButton />
      </WithDrawer>
    </Screen>
  );
}
