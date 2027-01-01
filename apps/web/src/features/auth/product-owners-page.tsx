import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { DeskPage } from '../../components/desk.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Group } from '../../components/group.tsx';
import { IdCard, Initials } from '../../components/id-card.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, RowButton, Rows, Stamp } from '../../components/rows.tsx';
import { Confirmation, Note, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { isWaiting, stateOf, wordFor } from './invite-rows.tsx';
import {
  cancelProductOwnerInvite,
  fetchProductOwnerHistory,
  fetchProductOwners,
  inviteProductOwner,
  PRODUCT_OWNERS_KEY,
  type ProductOwner,
  type ProductOwnerEvent,
  type ProductOwnerInvite,
  removeProductOwner,
} from './product-owner-api.ts';

const DAY = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const MOMENT = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

/** What is open beside the list. */
type Open = 'invite' | { readonly owner: number } | { readonly invite: number };

/** Who can open every HOA, and adding and removing them. Only Product Owners get here. */
export function ProductOwnersPage() {
  const opened = useOpened<Open>();
  const people = useQuery({
    queryKey: [...PRODUCT_OWNERS_KEY, 'list'],
    queryFn: ({ signal }) => fetchProductOwners(signal),
  });
  const open = opened.item;
  const owner = people.data?.owners.find(
    ({ id }) => open !== null && open !== 'invite' && 'owner' in open && id === open.owner,
  );
  const invite = people.data?.invites.find(
    ({ id }) => open !== null && open !== 'invite' && 'invite' in open && id === open.invite,
  );

  return (
    <DeskPage
      title="Product owners"
      summary="They can open every HOA. Add only people you trust with that."
      action={
        <Button
          onPress={(button) => {
            opened.show('invite', button);
          }}
        >
          Invite
        </Button>
      }
    >
      <WithDrawer
        beside={
          open === 'invite' ? (
            <InviteDrawer onClose={opened.close} />
          ) : owner !== undefined ? (
            <OwnerDrawer key={owner.id} owner={owner} onClose={opened.close} />
          ) : invite !== undefined ? (
            <OpenInviteDrawer key={invite.id} invite={invite} onClose={opened.close} />
          ) : (
            <DrawerHint>Press a person to see how to reach them, or to remove them.</DrawerHint>
          )
        }
      >
        <Loaded query={people}>
          {({ owners, invites }) => (
            <div className={styles.groups}>
              <Group title="Product owners">
                <Rows label="Product owners">
                  {owners.map((one) => (
                    <Row
                      key={one.id}
                      title={one.isYou ? `${one.name} (you)` : one.name}
                      line={cameFrom(one)}
                      start={<Initials name={one.name} />}
                      isPicked={one.id === owner?.id}
                      end={
                        <RowButton
                          label={`Open ${one.name}`}
                          isOpen={one.id === owner?.id}
                          onPress={(button) => {
                            opened.show({ owner: one.id }, button);
                          }}
                        />
                      }
                    />
                  ))}
                </Rows>
              </Group>
              {invites.length === 0 ? null : (
                <Group title="Waiting for an answer">
                  <Rows label="Waiting for an answer">
                    {invites.map((one) => (
                      <Row
                        key={one.id}
                        title={one.email}
                        line={stateText(one)}
                        isPicked={one.id === invite?.id}
                        end={
                          <>
                            <Stamp kind={isWaiting(one) ? 'waiting' : 'problem'}>
                              {wordFor(one)}
                            </Stamp>
                            <RowButton
                              label={`Open the invite of ${one.email}`}
                              isOpen={one.id === invite?.id}
                              onPress={(button) => {
                                opened.show({ invite: one.id }, button);
                              }}
                            />
                          </>
                        }
                      />
                    ))}
                  </Rows>
                </Group>
              )}
              <History />
            </div>
          )}
        </Loaded>
      </WithDrawer>
    </DeskPage>
  );
}

function cameFrom({ addedByName, addedAt }: ProductOwner): string {
  return addedByName === null
    ? 'The first Product Owner'
    : `Added by ${addedByName}, ${DAY.format(addedAt)}`;
}

/** `Expires Jan 8`. */
function stateText(invite: ProductOwnerInvite): string {
  const state = stateOf(invite);
  return `${state.charAt(0).toUpperCase()}${state.slice(1)}`;
}

/** Asks for the sign-in code each time, so that a phone or computer left open is not enough. */
function OwnCodeField({ error }: { readonly error: string | undefined }) {
  return (
    <TextField
      label="Your sign-in code"
      name="code"
      type="text"
      autoComplete="one-time-code"
      look="code"
      maxLength={12}
      placeholder="123456"
      hint="From your authenticator app, so that nobody can do this on a phone or computer you left open."
      error={error}
    />
  );
}

function useInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: inviteProductOwner,
    // An invite whose email failed is in the list too, so load it either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: PRODUCT_OWNERS_KEY }),
  });
}

function InviteDrawer({ onClose }: { readonly onClose: () => void }) {
  const invite = useInvite();
  const warning = generalError(invite.error, ['email', 'code']);
  return (
    <Drawer label="Invite a product owner" onClose={onClose}>
      <h2 className={styles.opened}>Invite a product owner</h2>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          invite.mutate({ email: textOf(form, 'email'), code: textOf(form, 'code') });
        }}
      >
        <TextField
          label="Their email"
          name="email"
          type="email"
          autoComplete="off"
          placeholder="person@example.com"
          error={fieldError(invite.error, 'email')}
        />
        <OwnCodeField error={fieldError(invite.error, 'code')} />
        {warning === null ? null : <Warning>{warning}</Warning>}
        {invite.isSuccess ? (
          <Confirmation>We sent an invite to {invite.variables.email}.</Confirmation>
        ) : null}
        <Button busy={invite.isPending}>Send invite</Button>
        <p className={styles.helper}>The link lasts 7 days and works once.</p>
      </form>
    </Drawer>
  );
}

/** One invite: sending it again, or stopping its link, such as after a typing mistake in the address. */
function OpenInviteDrawer({
  invite,
  onClose,
}: {
  readonly invite: ProductOwnerInvite;
  readonly onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const again = useInvite();
  const cancel = useMutation({
    mutationFn: cancelProductOwnerInvite,
    onSuccess: () => {
      sayDone(`The invite to ${invite.email} is cancelled. Its link no longer works.`);
      onClose();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: PRODUCT_OWNERS_KEY }),
  });
  const warning = generalError(again.error, ['code']) ?? generalError(cancel.error, []);
  return (
    <Drawer label={invite.email} onClose={onClose}>
      <h2 className={styles.opened}>{invite.email}</h2>
      <p className={styles.intro}>{stateText(invite)}</p>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const code = textOf(new FormData(event.currentTarget), 'code');
          again.mutate({ email: invite.email, code });
        }}
      >
        <OwnCodeField error={fieldError(again.error, 'code')} />
        {warning === null ? null : <Warning>{warning}</Warning>}
        {again.isSuccess ? (
          <Confirmation>
            We sent a new invite to {invite.email}. The older link no longer works.
          </Confirmation>
        ) : null}
        <Button busy={again.isPending}>Send again</Button>
        <Button
          kind="destructive"
          busy={cancel.isPending}
          onPress={() => {
            cancel.mutate(invite);
          }}
        >
          Cancel invite
        </Button>
      </form>
    </Drawer>
  );
}

function OwnerDrawer({
  owner,
  onClose,
}: {
  readonly owner: ProductOwner;
  readonly onClose: () => void;
}) {
  const [isAsking, setIsAsking] = useState(false);
  return (
    <Drawer label={owner.name} onClose={onClose}>
      <IdCard name={owner.name} line="Product Owner" contact={[owner.email]} />
      {owner.isYou ? (
        <Note>You can’t remove yourself. Another product owner can.</Note>
      ) : isAsking ? (
        <RemoveForm
          owner={owner}
          onRemoved={onClose}
          onCancel={() => {
            setIsAsking(false);
          }}
        />
      ) : (
        <Button
          kind="destructive"
          label={`Remove ${owner.name}`}
          onPress={() => {
            setIsAsking(true);
          }}
        >
          Remove
        </Button>
      )}
    </Drawer>
  );
}

function RemoveForm({
  owner,
  onRemoved,
  onCancel,
}: {
  readonly owner: ProductOwner;
  readonly onRemoved: () => void;
  readonly onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const remove = useMutation({
    mutationFn: removeProductOwner,
    onSuccess: () => {
      sayDone(`${owner.name} is removed and signed out everywhere.`);
      onRemoved();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: PRODUCT_OWNERS_KEY }),
  });
  const warning = generalError(remove.error, ['code']);
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const code = textOf(new FormData(event.currentTarget), 'code');
        remove.mutate({ id: owner.id, code });
      }}
    >
      <AskFirst
        question={`Remove ${owner.name}? This signs them out everywhere at once. They can’t open any HOA after this, and the invites they sent stop working.`}
        yes="Remove"
        busy={remove.isPending}
        onNo={onCancel}
      >
        <OwnCodeField error={fieldError(remove.error, 'code')} />
        {warning === null ? null : <Warning>{warning}</Warning>}
      </AskFirst>
    </form>
  );
}

/** Every invite, arrival and removal, newest first. */
function History() {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: [...PRODUCT_OWNERS_KEY, 'history', page],
    queryFn: ({ signal }) => fetchProductOwnerHistory(page, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <Group title="History">
      <Loaded query={history}>
        {({ items, total }) => (
          <>
            <Rows label="History">
              {items.map((event) => (
                <Row key={event.id} title={sentenceFor(event)} line={MOMENT.format(event.at)} />
              ))}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </>
        )}
      </Loaded>
    </Group>
  );
}

function sentenceFor({ action, actorName, personName, invitedEmail }: ProductOwnerEvent): string {
  const actor = actorName ?? 'Someone';
  const person = personName ?? 'Someone';
  switch (action) {
    case 'first_product_owner_added':
      return `${person} was made the first Product Owner`;
    case 'product_owner_invited':
      // The address goes with an invite that was cancelled.
      return `${actor} invited ${invitedEmail ?? 'someone'}`;
    case 'product_owner_invite_cancelled':
      return `${actor} cancelled an invite`;
    case 'product_owner_joined':
      return `${person} joined`;
    case 'product_owner_removed':
      break;
  }
  return `${actor} removed ${person}`;
}
