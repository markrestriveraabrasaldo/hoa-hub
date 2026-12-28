import { Button } from '../../components/button.tsx';
import { DeskPage } from '../../components/desk.tsx';
import { Note } from '../../components/slip.tsx';
import { PeopleActionResult, usePeopleActions } from './people-action.tsx';
import { PeopleSheet } from './people-sheet.tsx';

export function MembersPage() {
  const actions = usePeopleActions();

  return (
    <DeskPage title="Members" summary="The approved residents of your HOA, lot by lot">
      <PeopleActionResult actions={actions} />
      <PeopleSheet
        title="Residents"
        group="residents"
        empty="No residents yet."
        actions={actions}
        renderMore={(person) => {
          const other = person.residency === 'owner' ? 'tenant' : 'owner';
          return (
            <Button
              kind="secondary"
              label={`Change ${person.name} to ${other}`}
              busy={actions.isPending}
              onPress={() => {
                actions.mutate({ kind: 'change', person, residency: other });
              }}
            >
              Change to {other}
            </Button>
          );
        }}
      />
      <PeopleSheet
        title="Removed"
        group="removed"
        empty="Nobody has been removed."
        actions={actions}
      />
      <Note>
        Removing someone signs them out everywhere at once and locks the account. You can erase a
        removed person’s name, email and phone when they ask.
      </Note>
    </DeskPage>
  );
}
