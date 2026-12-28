import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders } from '../../components/rows.tsx';
import { Screen } from '../../components/screen.tsx';
import { Note } from '../../components/slip.tsx';
import { ROLE_NAMES } from './invite-rows.tsx';
import { fetchOwnDetails, type Person, RESIDENCY_NAMES } from './member-api.ts';
import { SignOutButton } from './sign-out-button.tsx';
import { meQuery } from './use-me.ts';

/** What hoa-hub knows about the person who is signed in. */
export function AccountPage() {
  const { data: me } = useQuery(meQuery);
  const hoaName = me?.membership?.hoaName;
  const own = useQuery({
    queryKey: ['own-details'],
    queryFn: ({ signal }) => fetchOwnDetails(signal),
    enabled: hoaName !== undefined,
  });

  if (hoaName === undefined) {
    return <Navigate to="/" replace />;
  }
  return (
    <Screen title="Account">
      <Loaded query={own}>{(person) => <Leaders items={detailsOf(person, hoaName)} />}</Loaded>
      <Note>
        Your HOA’s admins can see this too. When hoa-hub support looks, it is recorded. If something
        is wrong, tell your HOA Admin.
      </Note>
      <SignOutButton />
    </Screen>
  );
}

function detailsOf(person: Person, hoaName: string) {
  const { name, email, phone, role, lotName, residency } = person;
  return [
    { label: 'Name', value: name },
    { label: 'Email', value: email },
    { label: 'Mobile number', value: phone ?? 'None' },
    { label: 'HOA', value: hoaName },
    ...(role === 'hoa_member'
      ? [
          { label: 'Lot', value: lotName },
          { label: 'You are the', value: residency === null ? null : RESIDENCY_NAMES[residency] },
        ]
      : [{ label: 'Role', value: ROLE_NAMES[role] }]),
  ];
}
