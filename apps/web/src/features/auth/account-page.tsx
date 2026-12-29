import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders } from '../../components/rows.tsx';
import { Columns, Paper, Screen } from '../../components/screen.tsx';
import { Note } from '../../components/slip.tsx';
import { ROLE_NAMES } from './invite-rows.tsx';
import { fetchOwnDetails, type Person, RESIDENCY_NAMES } from './member-api.ts';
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

  if (place === undefined) {
    return <Navigate to="/" replace />;
  }
  return (
    <Screen title="Account">
      <Columns
        first={
          <Paper>
            <Loaded query={own}>
              {(person) => (
                <Leaders
                  items={detailsOf(person, {
                    label: hoaName === undefined ? 'Estate' : 'HOA',
                    value: place,
                  })}
                />
              )}
            </Loaded>
          </Paper>
        }
      >
        <Note>
          {hoaName === undefined
            ? 'Your estate’s admins can see this too. If something is wrong, tell your Estate Admin.'
            : 'Your HOA’s admins can see this too. When hoa-hub support looks, it is recorded. If something is wrong, tell your HOA Admin.'}
        </Note>
        <SignOutButton />
      </Columns>
    </Screen>
  );
}

function detailsOf(person: Person, place: { readonly label: string; readonly value: string }) {
  const { name, email, phone, role, lotName, residency } = person;
  return [
    { label: 'Name', value: name },
    { label: 'Email', value: email },
    { label: 'Mobile number', value: phone ?? 'None' },
    place,
    ...(role === 'hoa_member'
      ? [
          { label: 'Lot', value: lotName },
          { label: 'You are the', value: residency === null ? null : RESIDENCY_NAMES[residency] },
        ]
      : [{ label: 'Role', value: ROLE_NAMES[role] }]),
  ];
}
