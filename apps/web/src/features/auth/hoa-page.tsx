import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { Button } from '../../components/button.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Row, Rows } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { areaLabel } from './area-api.ts';
import styles from './auth.module.css';
import { fetchHoa, inviteFirstAdmin } from './hoa-api.ts';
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
        {({ adminCount, adminInvites, areas, joinLink }) => (
          <Sheets>
            <Sheet title="HOA Admins">
              <p className={styles.intro}>{adminsOf(adminCount)}</p>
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
            <Sheet title="Support">
              <p className={styles.intro}>
                Read-only access to the people of this HOA. Every look is recorded in its audit
                trail.
              </p>
              <Link to={`/hoas/${id}/support`} className={styles.link}>
                Open support view
              </Link>
            </Sheet>
            <Sheet title="Map">
              <p className={styles.intro}>
                Set up this HOA’s map. Every edit is recorded in its audit trail.
              </p>
              <Link to={`/hoas/${id}/map/edit`} className={styles.link}>
                Edit map
              </Link>
            </Sheet>
            <Sheet title="Join link">
              <p className={styles.code}>{joinLink}</p>
              <p className={styles.helper}>Residents use this link to ask to join.</p>
            </Sheet>
          </Sheets>
        )}
      </Loaded>
    </DeskPage>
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
