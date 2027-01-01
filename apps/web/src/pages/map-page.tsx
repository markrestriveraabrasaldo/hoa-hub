import { useQuery } from '@tanstack/react-query';
import { Navigate, useMatch } from 'react-router';
import { ButtonLink } from '../components/button.tsx';
import { DeskPage } from '../components/desk.tsx';
import { Screen } from '../components/screen.tsx';
import { IndexTabs } from '../components/tabs.tsx';
import { hasFeature, meQuery } from '../features/auth/use-me.ts';
import { MapView } from '../features/map/map-view.tsx';

const VIEWS = [
  { to: '/map', label: 'Map' },
  { to: '/map/dues', label: 'Dues view' },
];

/** The map of one's own HOA: on a phone screen for members and guards, at the desk for admins. */
export function MapPage() {
  const { data: me } = useQuery(meQuery);
  const isDuesView = useMatch('/map/dues') !== null;
  const membership = me?.membership;
  if (membership === undefined || membership === null) {
    return null;
  }
  const { hoaId, hoaName, role } = membership;
  const hasDues = hasFeature(me, 'dues');
  if (isDuesView && !hasDues) {
    return <Navigate to="/map" replace />;
  }
  return role === 'hoa_admin' ? (
    <DeskPage
      title="Map"
      summary={
        isDuesView ? 'Colors refresh when you open or reload the map.' : 'The map your members see.'
      }
      action={
        <ButtonLink kind="secondary" to="/map/edit">
          Edit map
        </ButtonLink>
      }
    >
      {hasDues ? <IndexTabs label="Views of the map" tabs={VIEWS} /> : null}
      <MapView hoaId={hoaId} role={role} isDuesView={isDuesView} hasBills={false} />
    </DeskPage>
  ) : (
    <Screen title="Map" kicker={hoaName} isFull>
      <MapView hoaId={hoaId} role={role} hasBills={role === 'hoa_member' && hasDues} />
    </Screen>
  );
}
