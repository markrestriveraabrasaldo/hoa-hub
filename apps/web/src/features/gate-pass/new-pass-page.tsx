import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Paper, Screen } from '../../components/screen.tsx';
import { NewPassForm } from './new-pass-form.tsx';
import { fetchLotPassForm, fetchPassForm } from './passes-api.ts';

/** A member's form for a visitor to their own lot. */
export function NewPassPage() {
  const about = useQuery({
    queryKey: ['pass-form'],
    queryFn: ({ signal }) => fetchPassForm(signal),
  });
  return (
    <Screen
      title="New gate pass"
      kicker={about.data === undefined ? undefined : `For ${about.data.lot.name}`}
      back={{ to: '/passes', name: 'passes' }}
    >
      <Loaded query={about}>
        {(loaded) => (
          <Paper isWide>
            <NewPassForm about={loaded} detailsAt="/passes" />
          </Paper>
        )}
      </Loaded>
    </Screen>
  );
}

/** An admin's form for a visitor to any lot. */
export function NewLotPassPage() {
  const { id = '' } = useParams();
  const about = useQuery({
    queryKey: ['pass-form', id],
    queryFn: ({ signal }) => fetchLotPassForm(id, signal),
  });
  return (
    <DeskPage
      title="New gate pass"
      summary={about.data === undefined ? 'For a visitor' : `For ${about.data.lot.name}`}
      back={{
        to: `/gate-passes/lots/${id}`,
        name: about.data === undefined ? 'the lot' : `passes for ${about.data.lot.name}`,
      }}
    >
      <Sheets>
        <Sheet title="Visitor">
          <Loaded query={about}>
            {(loaded) => <NewPassForm about={loaded} detailsAt="/gate-passes" />}
          </Loaded>
        </Sheet>
      </Sheets>
    </DeskPage>
  );
}
