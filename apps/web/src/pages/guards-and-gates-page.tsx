import { useQuery } from '@tanstack/react-query';
import { GuardsAndAdminsPage } from '../features/auth/guards-and-admins-page.tsx';
import { meQuery } from '../features/auth/use-me.ts';
import { GatesSheet } from '../features/gate-pass/gates-sheet.tsx';

/** The people who work for an HOA or an estate, and the gates its guards work at. */
export function GuardsAndGatesPage() {
  const { data: me } = useQuery(meQuery);
  const isEstate = me?.estate?.role === 'estate_admin';
  return <GuardsAndAdminsPage isEstate={isEstate} gates={<GatesSheet isEstate={isEstate} />} />;
}
