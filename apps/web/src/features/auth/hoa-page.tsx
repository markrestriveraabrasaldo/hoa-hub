import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button, ButtonLink } from '../../components/button.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Row, Rows } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { areaLabel } from './area-api.ts';
import styles from './auth.module.css';
import { DeleteButton, DeleteQuestion } from './delete-unused.tsx';
import { deleteHoa, fetchHoa, inviteFirstAdmin } from './hoa-api.ts';
import { adminsOf } from './hoas-page.tsx';
import { InviteRows } from './invite-rows.tsx';

const DATE = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

/** One HOA, as a Product Owner sees it: how many admins it has, and who lives there only through the support view. */
export function HoaPage() {
  const { id = '' } = useParams();
  const listKey = ['hoas', 'details', id];
  const hoa = useQuery({ queryKey: listKey, queryFn: ({ signal }) => fetchHoa(id, signal) });

  return (
    <DeskPage
      title={hoa.data?.name ?? 'HOA'}
      summary={hoa.data === undefined ? '' : `Created ${DATE.format(hoa.data.createdAt)}`}
      action={
        <Link to="/hoas" className={styles.link}>
          All HOAs
        </Link>
      }
    >
      <Loaded query={hoa}>
        {({ name, adminCount, adminInvites, areas, joinLink }) => (
          <Sheets>
            <Sheet title="HOA Admins">
              <p className={styles.intro}>{adminsOf(adminCount)}</p>
              {adminCount === 0 ? null : (
                <>
                  <ButtonLink kind="secondary" to={`/hoas/${id}/support`}>
                    See who they are
                  </ButtonLink>
                  <p className={styles.helper}>
                    Opens the support view, with the HOA Admins first. This is recorded in the HOA’s
                    audit trail.
                  </p>
                </>
              )}
              {adminInvites.length === 0 ? null : (
                <InviteRows
                  invites={adminInvites}
                  sendAgain={({ email }) => inviteFirstAdmin({ hoaId: id, email })}
                  listKey={listKey}
                />
              )}
            </Sheet>
            <InviteAdmin hoaId={id} listKey={listKey} />
            <Sheet title="Areas it owns">
              {areas.length === 0 ? (
                <p className={styles.intro}>None yet. Link it to a village or a phase.</p>
              ) : (
                <Rows label="Areas it owns">
                  {areas.map((area) => (
                    <Row key={area.id} title={areaLabel(area)} />
                  ))}
                </Rows>
              )}
              <Link to="/estates" className={styles.link}>
                Edit in Estates and areas
              </Link>
            </Sheet>
            <Sheet title="People, payments and gate log">
              <p className={styles.intro}>
                See who is in this HOA, what they paid and who came through its gates. You can only
                look, and every look is recorded in its audit trail.
              </p>
              <ButtonLink kind="secondary" to={`/hoas/${id}/support`}>
                Open support view
              </ButtonLink>
            </Sheet>
            <Sheet title="Map">
              <p className={styles.intro}>
                Set up this HOA’s map. Every edit is recorded in its audit trail.
              </p>
              <ButtonLink kind="secondary" to={`/hoas/${id}/map/edit`}>
                Edit map
              </ButtonLink>
            </Sheet>
            <Sheet title="Join link">
              <p className={styles.code}>{joinLink}</p>
              <p className={styles.helper}>Residents use this link to ask to join.</p>
            </Sheet>
            {adminCount > 0 ? null : <DeleteHoa id={id} name={name} />}
          </Sheets>
        )}
      </Loaded>
    </DeskPage>
  );
}

function DeleteHoa({ id, name }: { readonly id: string; readonly name: string }) {
  const navigate = useNavigate();
  const [isAsking, setIsAsking] = useState(false);
  return (
    <Sheet title="Delete this HOA">
      <p className={styles.intro}>
        Made by mistake? You can delete it as long as nobody has joined and it has no lots or map.
      </p>
      {isAsking ? (
        <DeleteQuestion
          name={name}
          also="Its areas will be free for another HOA, and its invites and join link will stop working."
          remove={() => deleteHoa(id)}
          onGone={() => navigate('/hoas', { replace: true })}
          onCancel={() => {
            setIsAsking(false);
          }}
        />
      ) : (
        <DeleteButton
          name={name}
          onPress={() => {
            setIsAsking(true);
          }}
        />
      )}
    </Sheet>
  );
}

function InviteAdmin({
  hoaId,
  listKey,
}: {
  readonly hoaId: string;
  readonly listKey: readonly string[];
}) {
  const queryClient = useQueryClient();
  const invite = useMutation({
    mutationFn: inviteFirstAdmin,
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
  const warning = generalError(invite.error, ['email']);

  return (
    <Sheet title="Invite an HOA Admin">
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          invite.mutate({ hoaId, email: textOf(new FormData(event.currentTarget), 'email') });
        }}
      >
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="off"
          placeholder="admin@example.com"
          hint="Invite links last 7 days and work once."
          error={fieldError(invite.error, 'email')}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
        {invite.isSuccess ? (
          <Confirmation>We sent an invite to {invite.variables.email}.</Confirmation>
        ) : null}
        <Button busy={invite.isPending}>Send invite</Button>
      </form>
    </Sheet>
  );
}
