import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { fetchInvites, sendInvite } from './invite-api.ts';
import { InviteRows, ROLE_NAMES } from './invite-rows.tsx';
import { PeopleActionResult, usePeopleActions } from './people-action.tsx';
import { PeopleSheet } from './people-sheet.tsx';

const INVITES_KEY = ['invites'];

interface GuardsAndAdminsPageProps {
  /** Room for the gates, which another part of the app draws. */
  readonly gates: ReactNode;
  /** For an Estate Admin, and not an HOA Admin. */
  readonly isEstate: boolean;
}

/** The people who work for an HOA or an estate. */
export function GuardsAndAdminsPage({ gates, isEstate }: GuardsAndAdminsPageProps) {
  const [page, setPage] = useState(1);
  const actions = usePeopleActions();
  const invites = useQuery({
    queryKey: [...INVITES_KEY, page],
    queryFn: ({ signal }) => fetchInvites(page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <DeskPage
      title={isEstate ? 'Gates and guards' : 'Guards and gates'}
      summary={
        isEstate
          ? 'Outer gates and gates shared by several HOAs'
          : 'Invite guards and admins, choose what each gate covers, and assign guards'
      }
    >
      <PeopleActionResult actions={actions} />
      <Sheets>
        {gates}
        <PeopleSheet
          title="Guards and admins"
          group="guards_and_admins"
          empty="No guards or admins yet."
          actions={actions}
        />
        {isEstate ? (
          <PeopleSheet
            title="Removed"
            group="removed"
            empty="Nobody has been removed."
            actions={actions}
          />
        ) : null}
        <InviteSomeone adminRole={isEstate ? 'estate_admin' : 'hoa_admin'} />
        <Sheet title="Waiting for an answer">
          <Loaded query={invites}>
            {({ items, total }) => (
              <>
                {total === 0 ? <p className={styles.intro}>No open invites.</p> : null}
                <InviteRows invites={items} sendAgain={sendInvite} listKey={INVITES_KEY} />
                <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
              </>
            )}
          </Loaded>
        </Sheet>
      </Sheets>
    </DeskPage>
  );
}

function InviteSomeone({ adminRole }: { readonly adminRole: 'estate_admin' | 'hoa_admin' }) {
  const queryClient = useQueryClient();
  const invite = useMutation({
    mutationFn: sendInvite,
    // An invite whose email failed is in the list too, so load it either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: INVITES_KEY }),
  });
  const warning = generalError(invite.error, ['email', 'role']);

  return (
    <Sheet title="Invite someone">
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          invite.mutate({ email: textOf(form, 'email'), role: textOf(form, 'role') });
        }}
      >
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="off"
          placeholder="guard@example.com"
          error={fieldError(invite.error, 'email')}
        />
        <ChoiceField
          label="Role"
          name="role"
          choices={(['security', adminRole] as const).map((role) => ({
            value: role,
            label: ROLE_NAMES[role],
          }))}
          error={fieldError(invite.error, 'role')}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
        {invite.isSuccess ? (
          <Confirmation>We sent an invite to {invite.variables.email}.</Confirmation>
        ) : null}
        <Button busy={invite.isPending}>Send invite</Button>
        <p className={styles.helper}>Invite links last 7 days and work once.</p>
      </form>
    </Sheet>
  );
}
