import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { IdCard } from '../../components/id-card.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders } from '../../components/rows.tsx';
import { Columns, Paper, Screen } from '../../components/screen.tsx';
import { Note } from '../../components/slip.tsx';
import { fetchOwnDetails, fetchOwnGates } from './member-api.ts';
import { placeOf } from './person-text.ts';
import { SignOutButton } from './sign-out-button.tsx';
import { meQuery } from './use-me.ts';

/** What hoa-hub knows about the person who is signed in. */
export function AccountPage() {
  const { data: me } = useQuery(meQuery);
  const hoaName = me?.membership?.hoaName;
  const place = hoaName ?? me?.estate?.estateName;
  const own = useQuery({
    queryKey: ['own-details'],
    queryFn: ({ signal }) => fetchOwnDetails(signal),
    enabled: place !== undefined,
  });

  const gates = useQuery({
    queryKey: ['own-gates'],
    queryFn: ({ signal }) => fetchOwnGates(signal),
    enabled: (me?.membership ?? me?.estate)?.role === 'security',
  });

  if (place === undefined) {
    return <Navigate to="/" replace />;
  }
  return (
    <Screen title="Account">
      <Columns
        first={
          <Loaded query={own}>
            {(person) => (
              <>
                <IdCard
                  name={person.name}
                  line={[placeOf(person), ...(gates.data ?? [])].join(' · ')}
                  contact={person.email === null ? [] : [person.email]}
                />
                <Paper>
                  <Leaders
                    items={[
                      { label: hoaName === undefined ? 'Estate' : 'HOA', value: place },
                      { label: 'Mobile number', value: person.phone ?? 'None' },
                    ]}
                  />
                </Paper>
              </>
            )}
          </Loaded>
        }
      >
        <Note>
          {hoaName === undefined
            ? 'Your estate’s admins can see this too. If something is wrong, tell your Estate Admin.'
            : 'Your HOA’s admins can see this too. When support looks, it is recorded. If something is wrong, tell your HOA Admin.'}
        </Note>
        <SignOutButton />
      </Columns>
    </Screen>
  );
}
