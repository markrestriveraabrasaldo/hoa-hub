import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Paper, Screen } from '../../components/screen.tsx';
import { NewPassForm } from './new-pass-form.tsx';
import { fetchLotPassForm, fetchPass, fetchPassForm, type PassForm } from './passes-api.ts';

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
            <FormFor about={loaded} />
          </Paper>
        )}
      </Loaded>
    </Screen>
  );
}

/** The form, filled in from an old pass when `Use again` on that pass led here. */
function FormFor({ about }: { readonly about: PassForm }) {
  const [search] = useSearchParams();
  const id = search.get('again');
  return id === null ? (
    <NewPassForm about={about} detailsAt="/passes" />
  ) : (
    <FilledInForm about={about} id={id} />
  );
}

function FilledInForm({ about, id }: { readonly about: PassForm; readonly id: string }) {
  const old = useQuery({
    queryKey: ['passes', id],
    queryFn: ({ signal }) => fetchPass(id, signal),
  });
  return (
    <Loaded query={old}>
      {(loaded) => <NewPassForm about={about} from={loaded} detailsAt="/passes" />}
    </Loaded>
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
