import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Pager, RowButton, Stamp } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import type { Opened } from '../../hooks/use-opened.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { fetchInvites, type OpenInvite, sendInvite } from './invite-api.ts';
import letterStyles from './invite-list.module.css';
import { isWaiting, ROLE_NAMES, stateOf, wordFor } from './invite-rows.tsx';

const INVITES_KEY = ['invites'];

/** The invites nobody has accepted yet, a page at a time. */
function useInvites(page: number) {
  return useQuery({
    queryKey: [...INVITES_KEY, page],
    queryFn: ({ signal }) => fetchInvites(page, signal),
    placeholderData: keepPreviousData,
  });
}

/** How many invites wait for an answer. Left out until it is known. */
export function useInviteCount(): number | undefined {
  return useInvites(1).data?.total;
}

interface InviteListProps {
  /** The email address of an invite, or the form that sends a new one. */
  readonly opened: Opened<string>;
  readonly isEstate: boolean;
  /** Not in an HOA that has its gate passes off. Then only admins are invited. */
  readonly hasGuards: boolean;
}

/** What is opened when it is not an invite. No email address is only this. */
export const NEW_INVITE = 'new';

/** The open invites, as letters. Pressing one shows how it stands and can send it again. */
export function InviteList({ opened, isEstate, hasGuards }: InviteListProps) {
  const [page, setPage] = useState(1);
  const invites = useInvites(page);
  const items = invites.data?.items ?? [];
  // Sent again it is a new invite, for the same person.
  const invite = items.find(({ email }) => email === opened.item);

  return (
    <WithDrawer
      beside={
        opened.item === NEW_INVITE ? (
          <InviteDrawer isEstate={isEstate} hasGuards={hasGuards} onClose={opened.close} />
        ) : invite !== undefined ? (
          <Drawer label={invite.email} onClose={opened.close}>
            <OpenedInvite key={invite.email} invite={invite} />
          </Drawer>
        ) : items.length === 0 ? null : (
          <DrawerHint>Press an invite to send it again.</DrawerHint>
        )
      }
    >
      <Loaded query={invites}>
        {({ items: shown, total }) => (
          <div className={styles.groups}>
            {total === 0 ? <p className={styles.intro}>No open invites.</p> : null}
            <ul aria-label="Open invites" className={letterStyles.letters}>
              {shown.map((one) => (
                <li
                  key={one.id}
                  className={[
                    letterStyles.letter,
                    !isWaiting(one) && letterStyles.stale,
                    one.email === invite?.email && letterStyles.picked,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div className={letterStyles.text}>
                    <p className={letterStyles.email}>{one.email}</p>
                    <p className={letterStyles.line}>
                      {ROLE_NAMES[one.role]} · {stateOf(one)}
                    </p>
                  </div>
                  <Stamp kind={isWaiting(one) ? 'waiting' : 'problem'}>{wordFor(one)}</Stamp>
                  <RowButton
                    label={`Open the invite of ${one.email}`}
                    isOpen={one.email === invite?.email}
                    onPress={(button) => {
                      opened.show(one.email, button);
                    }}
                  />
                </li>
              ))}
            </ul>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </div>
        )}
      </Loaded>
    </WithDrawer>
  );
}

/** One invite, and sending it again: inviting the same person once more is how that works. */
function OpenedInvite({ invite }: { readonly invite: OpenInvite }) {
  const queryClient = useQueryClient();
  const again = useMutation({
    mutationFn: sendInvite,
    onSettled: () => queryClient.invalidateQueries({ queryKey: INVITES_KEY }),
  });
  const warning = generalError(again.error, []);
  return (
    <>
      <h2 className={styles.opened}>{invite.email}</h2>
      <p className={styles.intro}>
        {ROLE_NAMES[invite.role]} · {stateOf(invite)}
      </p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      {again.isSuccess ? (
        <Confirmation>
          We sent a new invite to {invite.email}. The older link no longer works.
        </Confirmation>
      ) : null}
      <Button
        busy={again.isPending}
        onPress={() => {
          again.mutate({ email: invite.email, role: invite.role });
        }}
      >
        Send again
      </Button>
    </>
  );
}

/** The form that invites a guard or an admin. */
export function InviteDrawer({
  isEstate,
  hasGuards,
  onClose,
}: {
  readonly isEstate: boolean;
  readonly hasGuards: boolean;
  readonly onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const invite = useMutation({
    mutationFn: sendInvite,
    // An invite whose email failed is in the list too, so load it either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: INVITES_KEY }),
  });
  const warning = generalError(invite.error, ['email', 'role']);
  const adminRole = isEstate ? 'estate_admin' : 'hoa_admin';

  return (
    <Drawer label="Invite someone" onClose={onClose}>
      <h2 className={styles.opened}>Invite someone</h2>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          invite.mutate({
            email: textOf(form, 'email'),
            role: hasGuards ? textOf(form, 'role') : adminRole,
          });
        }}
      >
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="off"
          placeholder={hasGuards ? 'guard@example.com' : 'admin@example.com'}
          error={fieldError(invite.error, 'email')}
        />
        {hasGuards ? (
          <RadioField
            legend="Role"
            name="role"
            look="tabs"
            choices={(['security', adminRole] as const).map((role) => ({
              value: role,
              label: ROLE_NAMES[role],
            }))}
            initial="security"
            error={fieldError(invite.error, 'role')}
          />
        ) : null}
        {warning === null ? null : <Warning>{warning}</Warning>}
        {invite.isSuccess ? (
          <Confirmation>We sent an invite to {invite.variables.email}.</Confirmation>
        ) : null}
        <Button busy={invite.isPending}>Send invite</Button>
        <p className={styles.helper}>Invite links last 7 days and work once.</p>
      </form>
    </Drawer>
  );
}
