import { DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Group } from '../../components/group.tsx';
import { Initials } from '../../components/id-card.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, RowButton, Rows } from '../../components/rows.tsx';
import type { Opened } from '../../hooks/use-opened.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { InviteDrawer } from './invite-list.tsx';
import type { MemberInList } from './member-api.ts';
import { PeopleActionResult, usePeopleActions } from './people-action.tsx';
import { PersonDrawer } from './person-drawer.tsx';
import { nameOf, placeOf, statusOf } from './person-text.ts';
import { usePeople } from './use-people.ts';

interface StaffProps {
  /** The id of a person, or the form that invites someone. */
  readonly opened: Opened<number | 'invite'>;
  /** The gates each guard works at and where they are now, by the guard's id. Left out until it is known. */
  readonly places:
    | ReadonlyMap<
        number,
        { readonly worksAt: readonly string[]; readonly onDuty: string | undefined }
      >
    | undefined;
  /** For an Estate Admin, who also finds those removed here. An HOA has them under Members. */
  readonly isEstate: boolean;
  /** Not in an HOA that has its gate passes off. */
  readonly hasGuards: boolean;
}

const isGuard = ({ role, removedAt }: MemberInList) => role === 'security' && removedAt === null;

/** The people who work for an HOA or an estate. */
export function Staff({ opened, places, isEstate, hasGuards }: StaffProps) {
  const actions = usePeopleActions();
  const staff = usePeople('guards_and_admins');
  const removed = usePeople('removed', isEstate);
  const today = new Date(staff.people.dataUpdatedAt);
  const person = [
    ...(staff.people.data?.items ?? []),
    ...(isEstate ? (removed.people.data?.items ?? []) : []),
  ].find(({ id }) => id === opened.item);

  const lineOf = (someone: MemberInList): string[] => [
    ...statusOf(someone, today),
    ...(isGuard(someone) && places !== undefined
      ? [places.get(someone.id)?.worksAt.join(', ') ?? 'No gate yet']
      : []),
  ];
  const rowsOf = (
    title: string,
    people: readonly MemberInList[],
    look: 'normal' | 'closed' = 'normal',
  ) =>
    people.length === 0 ? null : (
      <Group title={title} look={look}>
        <Rows label={title}>
          {people.map((someone) => {
            const line = [
              ...(look === 'closed' ? [placeOf(someone)] : []),
              ...lineOf(someone),
            ].join(' · ');
            const place = isGuard(someone) ? places?.get(someone.id) : undefined;
            return (
              <Row
                key={someone.id}
                title={nameOf(someone)}
                start={<Initials name={someone.name} isHere={place?.onDuty !== undefined} />}
                {...(line === '' ? {} : { line })}
                isPicked={someone.id === person?.id}
                end={
                  <RowButton
                    label={`Open ${nameOf(someone)}`}
                    isOpen={someone.id === person?.id}
                    onPress={(button) => {
                      // What it says about the last one is not about this one.
                      actions.reset();
                      opened.show(someone.id, button);
                    }}
                  />
                }
              >
                {place === undefined ? null : (
                  <p className={place.onDuty === undefined ? styles.away : styles.onDuty}>
                    {place.onDuty ?? 'Not at a gate now'}
                  </p>
                )}
              </Row>
            );
          })}
        </Rows>
      </Group>
    );

  return (
    <>
      {person === undefined ? <PeopleActionResult actions={actions} /> : null}
      <WithDrawer
        beside={
          opened.item === 'invite' ? (
            <InviteDrawer isEstate={isEstate} hasGuards={hasGuards} onClose={opened.close} />
          ) : person === undefined ? (
            <DrawerHint>Press a person to see how to reach them, or to remove them.</DrawerHint>
          ) : (
            <PersonDrawer
              person={person}
              line={[placeOf(person), ...lineOf(person)].join(' · ')}
              actions={actions}
              onClose={opened.close}
            />
          )
        }
      >
        <Loaded query={staff.people}>
          {({ items, total }) => (
            <div className={styles.groups}>
              {total === 0 ? <p className={styles.intro}>No guards or admins yet.</p> : null}
              {rowsOf(
                isEstate ? 'Estate Admins' : 'HOA Admins',
                items.filter(({ role }) => role !== 'security'),
              )}
              {rowsOf(
                'Guards',
                items.filter(({ role }) => role === 'security'),
              )}
              <Pager page={staff.page} pageSize={PAGE_SIZE} total={total} onPage={staff.setPage} />
            </div>
          )}
        </Loaded>
        {isEstate ? (
          <Loaded query={removed.people}>
            {({ items, total }) => (
              <div className={styles.groups}>
                {total === 0 ? <p className={styles.intro}>Nobody has been removed.</p> : null}
                {rowsOf('Removed', items, 'closed')}
                <Pager
                  page={removed.page}
                  pageSize={PAGE_SIZE}
                  total={total}
                  onPage={removed.setPage}
                />
              </div>
            )}
          </Loaded>
        ) : null}
      </WithDrawer>
    </>
  );
}
