import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { meQuery } from '../features/auth/use-me.ts';
import { MapEditor } from '../features/map/map-editor.tsx';
import { NotFoundPage } from './problem-page.tsx';

/** An HOA Admin edits the map of their own HOA. */
export function EditMapPage() {
  const { data: me } = useQuery(meQuery);
  const hoaId = me?.membership?.hoaId;
  return hoaId === undefined ? null : <MapEditor hoaId={hoaId} asSupport={false} />;
}

/** A Product Owner edits the map of any HOA, as a setup service. */
export function SupportEditMapPage() {
  const { id = '' } = useParams();
  const hoaId = Number(id);
  return Number.isSafeInteger(hoaId) && hoaId > 0 ? (
    <MapEditor hoaId={hoaId} asSupport exit={<Link to={`/hoas/${id}`}>Exit</Link>} />
  ) : (
    <NotFoundPage />
  );
}
