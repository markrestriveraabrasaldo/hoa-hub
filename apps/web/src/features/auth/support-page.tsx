import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Button } from '../../components/button.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Group } from '../../components/group.tsx';
import { IdCard, Initials } from '../../components/id-card.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, RowButton, Rows, Stamp } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { LOAD_ONCE, SupportDesk } from '../../components/support-desk.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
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

/** In the order the list comes in. */
const GROUPS = [
  {
    title: 'Admins and guards',
    look: 'normal',
    has: ({ removedAt, role }: PersonInSupportList) => removedAt === null && role !== 'hoa_member',
  },
  {
    title: 'Residents',
    look: 'normal',
    has: ({ removedAt, role }: PersonInSupportList) => removedAt === null && role === 'hoa_member',
  },
  {
    title: 'Removed',
    look: 'closed',
    has: ({ removedAt }: PersonInSupportList) => removedAt !== null,
  },
] as const;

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
  const opened = useOpened<number>();
  const erase = useMutation({
    mutationFn: eraseForSupport,
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
  const warning = generalError(erase.error, []);

  const items = people.data?.items ?? [];
  // Someone whose details were just erased has nothing more to open.
  const person = items.find((one) => one.id === opened.item && !one.erased);

  return (
    <SupportDesk hoaId={id} hoaName={hoa.data?.name}>
      {warning === null ? null : <Warning>{warning}</Warning>}
      {erase.isSuccess ? <Confirmation>The name, email and phone are erased.</Confirmation> : null}
      <WithDrawer
        beside={
          person !== undefined ? (
            <Drawer label={person.name} onClose={opened.close}>
              <OnePerson
                key={person.id}
                hoaId={id}
                person={person}
                busy={erase.isPending}
                onErase={() => {
                  erase.mutate({ hoaId: id, id: person.id });
                }}
              />
            </Drawer>
          ) : items.length === 0 ? null : (
            <DrawerHint>Press a person to see how to reach them.</DrawerHint>
          )
        }
      >
        <Loaded query={people}>
          {({ items: shown, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>Nobody has joined yet.</p> : null}
              {GROUPS.map(({ title, look, has }) => ({ title, look, inside: shown.filter(has) }))
                .filter(({ inside }) => inside.length > 0)
                .map(({ title, look, inside }) => (
                  <Group key={title} title={title} look={look}>
                    <Rows label={title}>
                      {inside.map((one) => (
                        <Row
                          key={one.id}
                          title={nameOf(one)}
                          start={<Initials name={one.name} />}
                          line={placeOf(one)}
                          isPicked={one.id === person?.id}
                          end={
                            one.erased ? (
                              <Stamp kind="problem">Removed</Stamp>
                            ) : (
                              <RowButton
                                label={`Open ${one.name}`}
                                isOpen={one.id === person?.id}
                                onPress={(button) => {
                                  opened.show(one.id, button);
                                }}
                              />
                            )
                          }
                        />
                      ))}
                    </Rows>
                  </Group>
                ))}
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </WithDrawer>
    </SupportDesk>
  );
}

/** Who someone is. How to reach them shows only after one more press, because that look is recorded. */
function OnePerson({
  hoaId,
  person,
  busy,
  onErase,
}: {
  readonly hoaId: string;
  readonly person: PersonInSupportList;
  readonly busy: boolean;
  readonly onErase: () => void;
}) {
  const [state, setState] = useState<'closed' | 'open' | 'asking'>('closed');
  const isRemoved = person.removedAt !== null;
  const canErase = isRemoved && !person.isBack;
  const card = { name: nameOf(person), line: placeOf(person), isOver: isRemoved };

  if (state === 'asking') {
    return (
      <>
        <IdCard {...card} contact={[]} />
        <EraseQuestion
          name={person.name}
          busy={busy}
          onYes={onErase}
          onNo={() => {
            setState('closed');
          }}
        />
      </>
    );
  }
  return (
    <>
      {state === 'open' ? (
        <OpenedCard hoaId={hoaId} id={person.id} card={card} />
      ) : (
        <>
          <IdCard {...card} contact={[]} />
          <Button
            onPress={() => {
              setState('open');
            }}
          >
            Show email and phone
          </Button>
          <p className={styles.helper}>This is recorded in the HOA’s audit trail.</p>
        </>
      )}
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
  );
}

function OpenedCard({
  hoaId,
  id,
  card,
}: {
  readonly hoaId: string;
  readonly id: number;
  readonly card: { readonly name: string; readonly line: string; readonly isOver: boolean };
}) {
  const details = useQuery({
    queryKey: ['support', hoaId, 'person', id],
    queryFn: () => fetchForSupport(hoaId, id),
    ...LOAD_ONCE,
  });
  return (
    <Loaded query={details}>
      {({ email, phone }) => (
        <>
          <IdCard {...card} contact={[email ?? 'No email', phone ?? 'No mobile number']} />
          <p className={styles.helper}>You opened these details. The HOA can see that.</p>
        </>
      )}
    </Loaded>
  );
}
