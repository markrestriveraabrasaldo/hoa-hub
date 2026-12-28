import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { DeskPage } from '../components/desk.tsx';
import { Screen } from '../components/screen.tsx';
import { meQuery } from '../features/auth/use-me.ts';
import { MapView } from '../features/map/map-view.tsx';

/** The map of one's own HOA: on a phone screen for members and guards, at the desk for admins. */
export function MapPage() {
  const { data: me } = useQuery(meQuery);
  const membership = me?.membership;
  if (membership === undefined || membership === null) {
    return null;
  }
  const { hoaId, hoaName, role } = membership;
  return role === 'hoa_admin' ? (
    <DeskPage
      title="Map"
      summary="The map your members see."
      action={<Link to="/map/edit">Edit map</Link>}
    >
      <MapView hoaId={hoaId} isFullScreen={false} />
    </DeskPage>
  ) : (
    <Screen title="Map" kicker={hoaName} isFull>
      <MapView hoaId={hoaId} isFullScreen />
    </Screen>
  );
}
