import { useState } from 'react';
import { DeskPage } from '../../components/desk.tsx';
import { DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Group } from '../../components/group.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Pager, Row, RowButton, Rows } from '../../components/rows.tsx';
import { Note } from '../../components/slip.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import { useSettled } from '../../hooks/use-settled.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { type MemberInList, RESIDENCY_NAMES } from './member-api.ts';
import { PeopleActionResult, type PeopleActions, usePeopleActions } from './people-action.tsx';
import peopleStyles from './people.module.css';
import { PersonDrawer } from './person-drawer.tsx';
import { nameOf, personLine, statusOf } from './person-text.ts';
import { byPlace, labelOf, type Place, shortNameOf } from './places.ts';
import { usePeopleByPlace } from './use-people.ts';

type Part = 'residents' | 'removed';

const TABS = [
  { to: '/members', label: 'Residents' },
  { to: '/members/removed', label: 'Removed' },
];
const EMPTY: Readonly<Record<Part, string>> = {
  residents: 'No residents yet.',
  removed: 'Nobody has been removed.',
};

/** The people of an HOA, lot by lot under each phase. Pressing one shows what an admin can do. */
export function MembersPage({ part }: { readonly part: Part }) {
  return (
    <DeskPage title="Members" summary="The approved residents of your HOA, lot by lot">
      <IndexTabs label="Members" tabs={TABS} />
      <People key={part} part={part} />
    </DeskPage>
  );
}

function People({ part }: { readonly part: Part }) {
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  const { page, setPage, people } = usePeopleByPlace(part, search);
  const actions = usePeopleActions();
  const opened = useOpened<number>();
  const today = new Date(people.dataUpdatedAt);
  const items = people.data?.items ?? [];
  const person = items.find(({ id }) => id === opened.item);

  return (
    <>
      {person === undefined ? <PeopleActionResult actions={actions} /> : null}
      <WithDrawer
        beside={
          person !== undefined ? (
            <PersonDrawer
              person={person}
              line={personLine(person, today)}
              actions={actions}
              onClose={opened.close}
            >
              {part === 'residents' ? <ResidencyField person={person} actions={actions} /> : null}
            </PersonDrawer>
          ) : items.length === 0 ? null : (
            <DrawerHint>
              {part === 'residents'
                ? 'Press a person to see how to reach them, change owner or tenant, or remove them.'
                : 'Press a person to erase their details.'}
            </DrawerHint>
          )
        }
      >
        <TextField
          label="Find a person"
          name="search"
          type="search"
          autoComplete="off"
          placeholder="Name or lot"
          onType={(text) => {
            setTyped(text);
            setPage(1);
          }}
        />
        <Loaded query={people}>
          {({ items: shown, total, places }) => (
            <div className={styles.groups}>
              {total === 0 ? (
                <p className={styles.intro}>
                  {search === '' ? EMPTY[part] : `Nobody here matches “${search}”.`}
                </p>
              ) : null}
              <PeopleByPhase
                part={part}
                people={shown}
                places={places}
                today={today}
                pickedId={person?.id ?? null}
                onPick={({ id }, button) => {
                  // What it says about the last one is not about this one.
                  actions.reset();
                  opened.show(id, button);
                }}
              />
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </div>
          )}
        </Loaded>
        <Note>
          Removing someone signs them out everywhere at once and locks the account. You can erase a
          removed person’s name, email and phone when they ask.
        </Note>
      </WithDrawer>
    </>
  );
}

function PeopleByPhase({
  part,
  people,
  places,
  today,
  pickedId,
  onPick,
}: {
  readonly part: Part;
  readonly people: readonly MemberInList[];
  readonly places: readonly Place[];
  readonly today: Date;
  readonly pickedId: number | null;
  readonly onPick: (person: MemberInList, button: HTMLButtonElement) => void;
}) {
  const residents = people.filter(({ role }) => role === 'hoa_member');
  const staff = people.filter(({ role }) => role !== 'hoa_member');
  const everyone = part === 'residents' ? 'All residents' : 'Residents';
  const groups = [
    ...(places.length > 1
      ? byPlace(residents).map(({ place, items }) => ({
          title: place === null ? 'No phase yet' : shortNameOf(place, places),
          items,
        }))
      : [{ title: places[0]?.name ?? everyone, items: residents }]),
    { title: 'Guards and admins', items: staff },
  ].filter(({ items }) => items.length > 0);

  return groups.map(({ title, items }) => (
    <Group key={title} title={title} look={part === 'removed' ? 'closed' : 'normal'}>
      <Rows label={`${part === 'removed' ? 'Removed' : 'Residents'}, ${title}`}>
        {items.map((person) => (
          <Row
            key={person.id}
            title={nameOf(person)}
            start={<LotNumber person={person} />}
            line={lineOf(person, today)}
            isPicked={person.id === pickedId}
            end={
              <>
                {part === 'removed' || person.residency === null ? null : (
                  <span
                    className={
                      person.residency === 'owner'
                        ? `${peopleStyles.tag} ${peopleStyles.owner}`
                        : peopleStyles.tag
                    }
                  >
                    {RESIDENCY_NAMES[person.residency]}
                  </span>
                )}
                <RowButton
                  label={`Open ${nameOf(person)}`}
                  isOpen={person.id === pickedId}
                  onPress={(button) => {
                    onPick(person, button);
                  }}
                />
              </>
            }
          />
        ))}
      </Rows>
    </Group>
  ));
}

/** The phase stands above the row already. */
function lineOf(person: MemberInList, today: Date): string {
  if (person.lotName === null) {
    return personLine(person, today);
  }
  return [labelOf(person.lotName, person.area).name, ...statusOf(person, today)].join(' · ');
}

/** The number of the lot, as on its gatepost. The line beside it has the whole name. */
function LotNumber({ person }: { readonly person: MemberInList }) {
  const number = person.lotName === null ? null : labelOf(person.lotName, person.area).number;
  return (
    <span aria-hidden="true" className={peopleStyles.number}>
      {number ?? <TabIcon name={person.lotName === null ? 'person' : 'house'} />}
    </span>
  );
}

/** Marks a resident as owner or tenant as soon as one is pressed. */
function ResidencyField({
  person,
  actions,
}: {
  readonly person: MemberInList;
  readonly actions: PeopleActions;
}) {
  const { variables, isPending } = actions;
  const isChanging = isPending && variables.kind === 'change';
  return (
    <RadioField
      legend="Lives here as"
      name="residency"
      look="tabs"
      choices={[
        { value: 'owner', label: RESIDENCY_NAMES.owner },
        { value: 'tenant', label: RESIDENCY_NAMES.tenant },
      ]}
      picked={isChanging ? variables.residency : (person.residency ?? undefined)}
      onPick={(value) => {
        if (!isPending && (value === 'owner' || value === 'tenant')) {
          actions.mutate({ kind: 'change', person, residency: value });
        }
      }}
    />
  );
}
