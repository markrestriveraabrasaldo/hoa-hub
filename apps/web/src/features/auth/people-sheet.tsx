import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows } from '../../components/rows.tsx';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { EraseQuestion } from './erase-question.tsx';
import { fetchMembers, type MemberGroup, type MemberInList } from './member-api.ts';
import { PEOPLE_KEY, type PeopleActions } from './people-action.tsx';
import { nameOf, placeOf, removedOn } from './person-text.ts';

interface PeopleSheetProps {
  readonly title: string;
  readonly group: MemberGroup;
  /** What to say when nobody is in it. */
  readonly empty: string;
  readonly actions: PeopleActions;
  /** Another button for a person, before Remove. */
  readonly renderMore?: (person: MemberInList) => ReactNode;
}

/** One group of people of the HOA. An admin can remove them, or erase the details of those removed. */
export function PeopleSheet({ title, group, empty, actions, renderMore }: PeopleSheetProps) {
  const [page, setPage] = useState(1);
  const [asking, setAsking] = useState<number | null>(null);
  const people = useQuery({
    queryKey: [...PEOPLE_KEY, group, page],
    queryFn: ({ signal }) => fetchMembers(group, page, signal),
    placeholderData: keepPreviousData,
  });
  const isRemoved = group === 'removed';

  function answersFor(person: MemberInList): ReactNode {
    if (person.erased || person.isBack) {
      return undefined;
    }
    const isAsked = asking === person.id;
    const question = {
      busy: actions.isPending,
      onYes: () => {
        actions.mutate(
          { kind: isRemoved ? 'erase' : 'remove', person },
          {
            onSettled: () => {
              setAsking(null);
            },
          },
        );
      },
      onNo: () => {
        setAsking(null);
      },
    };
    if (isAsked) {
      return isRemoved ? (
        <EraseQuestion name={person.name} {...question} />
      ) : (
        <AskFirst
          question={`Remove ${person.isYou ? 'yourself' : person.name}? This signs ${person.isYou ? 'you' : 'them'} out everywhere at once. Only an admin can let ${person.isYou ? 'you' : 'them'} back in.`}
          yes="Remove"
          {...question}
        />
      );
    }
    return (
      <>
        {renderMore?.(person)}
        <Button
          kind="destructive"
          label={isRemoved ? `Erase details of ${person.name}` : `Remove ${person.name}`}
          busy={actions.isPending}
          onPress={() => {
            setAsking(person.id);
          }}
        >
          {isRemoved ? 'Erase details' : 'Remove'}
        </Button>
      </>
    );
  }

  return (
    <Sheet title={title}>
      <Loaded query={people}>
        {({ items, total }) => (
          <>
            {total === 0 ? <p className={styles.intro}>{empty}</p> : null}
            <Rows label={title}>
              {items.map((person) => (
                <Row
                  key={person.id}
                  title={nameOf(person)}
                  line={lineFor(person, new Date(people.dataUpdatedAt))}
                  end={answersFor(person)}
                >
                  <Contact person={person} />
                </Row>
              ))}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </>
        )}
      </Loaded>
    </Sheet>
  );
}

function lineFor(person: MemberInList, today: Date): string {
  const parts = [placeOf(person)];
  if (person.isYou) {
    parts.push('you');
  }
  if (person.removedAt !== null) {
    parts.push(removedOn(person.removedAt, today));
    if (person.isBack) {
      parts.push('came back or asked to');
    }
  }
  return parts.join(' · ');
}

function Contact({ person }: { readonly person: MemberInList }) {
  const ways = [person.email, person.phone].filter((way) => way !== null);
  return ways.length === 0 ? null : <p className={styles.contact}>{ways.join(' · ')}</p>;
}
