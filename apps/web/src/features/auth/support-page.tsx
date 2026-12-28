import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '../../components/button.tsx';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders, Pager, Row, Rows, Stamp } from '../../components/rows.tsx';
import { Confirmation, Note, Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { EraseQuestion } from './erase-question.tsx';
import { fetchHoa } from './hoa-api.ts';
import {
  eraseForSupport,
  fetchForSupport,
  fetchSupportList,
  type PersonInSupportList,
} from './member-api.ts';
import { nameOf, placeOf } from './person-text.ts';

/**
 * Every load is written to the HOA's audit trail, so nothing here loads again
 * by itself, and nothing is kept once it is closed.
 */
const LOAD_ONCE = { staleTime: Infinity, gcTime: 0 };

/** A Product Owner's look at the people of one HOA. Read-only, but for erasing a removed person's details. */
export function SupportPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const listKey = ['support', id, 'list'];
  const hoa = useQuery({
    queryKey: ['hoas', 'details', id],
    queryFn: ({ signal }) => fetchHoa(id, signal),
  });
  const people = useQuery({
    queryKey: [...listKey, page],
    queryFn: () => fetchSupportList(id, page),
    placeholderData: keepPreviousData,
    ...LOAD_ONCE,
  });
  const erase = useMutation({
    mutationFn: eraseForSupport,
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
  const warning = generalError(erase.error, []);

  return (
    <DeskPage
      title="Support view"
      summary={hoa.data?.name ?? ''}
      action={
        <Link to={`/hoas/${id}`} className={styles.link}>
          Exit support view
        </Link>
      }
    >
      <Note>Read-only. Everything you open here is recorded in this HOA’s audit trail.</Note>
      {warning === null ? null : <Warning>{warning}</Warning>}
      {erase.isSuccess ? <Confirmation>The name, email and phone are erased.</Confirmation> : null}
      <Sheet title="Members">
        <Loaded query={people}>
          {({ items, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>Nobody has joined yet.</p> : null}
              <Rows label="Members">
                {items.map((person) => (
                  <SupportRow
                    key={person.id}
                    hoaId={id}
                    person={person}
                    busy={erase.isPending}
                    onErase={() => {
                      erase.mutate({ hoaId: id, id: person.id });
                    }}
                  />
                ))}
              </Rows>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </Sheet>
    </DeskPage>
  );
}

interface SupportRowProps {
  readonly hoaId: string;
  readonly person: PersonInSupportList;
  readonly busy: boolean;
  readonly onErase: () => void;
}

function SupportRow({ hoaId, person, busy, onErase }: SupportRowProps) {
  const [state, setState] = useState<'closed' | 'open' | 'asking'>('closed');
  const isRemoved = person.removedAt !== null;
  const canErase = isRemoved && !person.isBack;

  return (
    <Row
      title={nameOf(person)}
      line={placeOf(person)}
      end={
        person.erased ? (
          <Stamp kind="problem">Removed</Stamp>
        ) : state === 'asking' ? (
          <EraseQuestion
            name={person.name}
            busy={busy}
            onYes={onErase}
            onNo={() => {
              setState('closed');
            }}
          />
        ) : (
          <>
            {isRemoved ? <Stamp kind="problem">Removed</Stamp> : null}
            <Button
              kind="secondary"
              label={`${state === 'open' ? 'Close' : 'Open'} details of ${person.name}`}
              onPress={() => {
                setState(state === 'open' ? 'closed' : 'open');
              }}
            >
              {state === 'open' ? 'Close' : 'Open details'}
            </Button>
            {canErase ? (
              <Button
                kind="destructive"
                label={`Erase details of ${person.name}`}
                onPress={() => {
                  setState('asking');
                }}
              >
                Erase details
              </Button>
            ) : null}
          </>
        )
      }
    >
      {state === 'open' ? <OpenedDetails hoaId={hoaId} id={person.id} /> : null}
    </Row>
  );
}

function OpenedDetails({ hoaId, id }: { readonly hoaId: string; readonly id: number }) {
  const details = useQuery({
    queryKey: ['support', hoaId, 'person', id],
    queryFn: () => fetchForSupport(hoaId, id),
    ...LOAD_ONCE,
  });
  return (
    <Loaded query={details}>
      {({ email, phone }) => (
        <Leaders
          items={[
            { label: 'Email', value: email ?? 'None' },
            { label: 'Mobile number', value: phone ?? 'None' },
          ]}
        />
      )}
    </Loaded>
  );
}
