import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders } from '../../components/rows.tsx';
import { Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { dayAndTime } from './pass-times.ts';
import { statusOf, typeName } from './pass-words.ts';
import { fetchPass, type PassDetails } from './passes-api.ts';
import { Ticket } from './ticket.tsx';

/** One pass of a member's lot, right after it was made and later on. */
export function PassPage() {
  const { id = '' } = useParams();
  const pass = useQuery({
    queryKey: ['passes', id],
    queryFn: ({ signal }) => fetchPass(id, signal),
  });
  return (
    <Screen
      title={pass.data === undefined ? 'Gate pass' : statusOf(pass.data).title}
      kicker={pass.data === undefined ? undefined : `${typeName(pass.data)} · ${pass.data.lotName}`}
      backTo="/passes"
    >
      <Loaded query={pass}>
        {(loaded) => (
          <>
            {loaded.status === 'waiting_approval' ? (
              <Note>Your HOA Admin has to approve this pass before it starts.</Note>
            ) : null}
            {loaded.rejectionReason === null ? null : (
              <Warning>{`Your HOA Admin said: ${loaded.rejectionReason}`}</Warning>
            )}
            <Ticket pass={loaded} />
            <Visit pass={loaded} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function Visit({ pass }: { readonly pass: PassDetails }) {
  return (
    <Sheet title="Visit">
      <Leaders
        items={[
          { label: 'Created', value: dayAndTime(pass.createdAt, pass.timeZone) },
          ...(pass.plateNumber === null
            ? []
            : [{ label: 'Plate number', value: pass.plateNumber }]),
          ...(pass.note === null ? [] : [{ label: 'Note', value: pass.note }]),
        ]}
      />
    </Sheet>
  );
}
