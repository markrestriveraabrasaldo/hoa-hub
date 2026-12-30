import { type ReactNode, useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { Drawer } from '../../components/drawer.tsx';
import { IdCard } from '../../components/id-card.tsx';
import { EraseQuestion } from './erase-question.tsx';
import type { MemberInList } from './member-api.ts';
import { PeopleActionResult, type PeopleActions } from './people-action.tsx';
import { nameOf } from './person-text.ts';

interface PersonDrawerProps {
  readonly person: MemberInList;
  /** Under the name. */
  readonly line: string;
  readonly actions: PeopleActions;
  readonly onClose: () => void;
  /** More that can be changed, before Remove. */
  readonly children?: ReactNode;
}

/** The ID card of someone in the HOA or estate, and removing them. For someone who was removed, erasing their details. */
export function PersonDrawer({ person, line, actions, onClose, children }: PersonDrawerProps) {
  const isRemoved = person.removedAt !== null;
  const contact = [person.email, person.phone].filter((way) => way !== null);
  return (
    <Drawer label={nameOf(person)} onClose={onClose}>
      <IdCard name={nameOf(person)} line={line} contact={contact} isOver={isRemoved} />
      <PeopleActionResult actions={actions} />
      {children}
      {person.erased || person.isBack ? null : (
        <LetGo key={person.id} person={person} isRemoved={isRemoved} actions={actions} />
      )}
    </Drawer>
  );
}

/** Removing someone, or erasing the details of someone who was removed. Either asks first. */
function LetGo({
  person,
  isRemoved,
  actions,
}: Pick<PersonDrawerProps, 'person' | 'actions'> & { readonly isRemoved: boolean }) {
  const [isAsking, setIsAsking] = useState(false);
  const close = (): void => {
    setIsAsking(false);
  };
  if (!isAsking) {
    return (
      <Button
        kind="destructive"
        label={isRemoved ? `Erase details of ${person.name}` : `Remove ${person.name}`}
        busy={actions.isPending}
        onPress={() => {
          setIsAsking(true);
        }}
      >
        {isRemoved ? 'Erase details' : 'Remove'}
      </Button>
    );
  }
  const question = {
    busy: actions.isPending,
    onYes: () => {
      actions.mutate({ kind: isRemoved ? 'erase' : 'remove', person }, { onSettled: close });
    },
    onNo: close,
  };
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
