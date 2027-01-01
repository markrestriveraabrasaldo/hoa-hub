import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, ButtonLink } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Drawer } from '../../components/drawer.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Row, RowButton, RowLink, Rows } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { type IconName, TabIcon } from '../../components/tab-icon.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { type Area, areaLabel } from './area-api.ts';
import styles from './auth.module.css';
import { DeleteQuestion } from './delete-unused.tsx';
import { deleteHoa, fetchHoa, type HoaDetails, inviteFirstAdmin } from './hoa-api.ts';
import { featuresLine, HoaFeatures } from './hoa-features.tsx';
import folderStyles from './hoas.module.css';
import { InviteRows } from './invite-rows.tsx';
import { adminsOf } from './person-text.ts';

const DATE = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const TITLES = {
  invite: 'Invite an HOA Admin',
  features: 'Features',
  areas: 'Areas it owns',
  link: 'Join link',
  delete: 'Delete this HOA',
};
type Part = keyof typeof TITLES;

/** One HOA, as a Product Owner sees it: how many admins it has, and who lives there only through the support view. */
export function OpenHoa({ id, onClose }: { readonly id: string; readonly onClose: () => void }) {
  const [part, setPart] = useState<Part | null>(null);
  const listKey = ['hoas', 'details', id];
  const hoa = useQuery({ queryKey: listKey, queryFn: ({ signal }) => fetchHoa(id, signal) });
  const back = () => {
    setPart(null);
  };

  return (
    <Drawer label={part === null ? (hoa.data?.name ?? 'HOA') : TITLES[part]} onClose={onClose}>
      <Loaded query={hoa}>
        {(details) =>
          part === null ? (
            <Overview id={id} hoa={details} listKey={listKey} onPart={setPart} />
          ) : (
            <>
              <div>
                <p className={styles.helper}>{details.name}</p>
                <h2 className={styles.opened}>{TITLES[part]}</h2>
              </div>
              <OpenPart id={id} hoa={details} part={part} listKey={listKey} onBack={back} />
            </>
          )
        }
      </Loaded>
    </Drawer>
  );
}

/** Everything a Product Owner can do with it, a line each. */
function Overview({
  id,
  hoa: { name, createdAt, adminCount, adminInvites, areas, features },
  listKey,
  onPart,
}: {
  readonly id: string;
  readonly hoa: HoaDetails;
  readonly listKey: readonly string[];
  readonly onPart: (part: Part) => void;
}) {
  const open = (part: Part, title: string) => (
    <RowButton
      label={title}
      isOpen={false}
      onPress={() => {
        onPart(part);
      }}
    />
  );
  const invite = adminCount === 0 ? 'Invite its first HOA Admin' : TITLES.invite;
  return (
    <>
      <div>
        <h2 className={styles.opened}>{name}</h2>
        <p className={styles.helper}>Created {DATE.format(createdAt)}</p>
      </div>
      {adminInvites.length === 0 ? null : (
        <InviteRows
          invites={adminInvites}
          sendAgain={({ email }) => inviteFirstAdmin({ hoaId: id, email })}
          listKey={listKey}
        />
      )}
      <Rows label={`About ${name}`}>
        <Row
          title={invite}
          line={adminsOf(adminCount)}
          start={<Badge icon="mail" />}
          end={open('invite', invite)}
        />
        <Row
          title="Support view"
          line="Its admins, members, payments and gate log. Every look is recorded."
          start={<Badge icon="eye" />}
          end={<RowLink to={`/hoas/${id}/support`} label="Support view" />}
        />
        <Row
          title={TITLES.features}
          line={featuresLine(features)}
          start={<Badge icon="list" />}
          end={open('features', TITLES.features)}
        />
        <Row
          title="Edit map"
          line="Every edit is recorded"
          start={<Badge icon="map" />}
          end={<RowLink to={`/hoas/${id}/map/edit`} label="Edit map" />}
        />
        <Row
          title={TITLES.areas}
          line={countOf(areas)}
          start={<Badge icon="house" />}
          end={open('areas', TITLES.areas)}
        />
        <Row
          title={TITLES.link}
          line="For its residents"
          start={<Badge icon="link" />}
          end={open('link', TITLES.link)}
        />
        {adminCount > 0 ? null : (
          <Row
            title={TITLES.delete}
            line="As long as nobody has joined"
            start={<Badge icon="trash" />}
            end={open('delete', `Delete ${name}`)}
          />
        )}
      </Rows>
    </>
  );
}

function countOf(areas: readonly Area[]): string {
  if (areas.length === 0) {
    return 'None yet';
  }
  return areas.length === 1 ? '1 village or phase' : `${String(areas.length)} villages and phases`;
}

function OpenPart({
  id,
  hoa: { name, areas, joinLink },
  part,
  listKey,
  onBack,
}: {
  readonly id: string;
  readonly hoa: HoaDetails;
  readonly part: Part;
  readonly listKey: readonly string[];
  readonly onBack: () => void;
}) {
  const navigate = useNavigate();
  if (part === 'delete') {
    return (
      <>
        <p className={styles.intro}>
          Made by mistake? You can delete it as long as nobody has joined and it has no lots or map.
        </p>
        <DeleteQuestion
          name={name}
          also="Its areas will be free for another HOA, and its invites and join link will stop working."
          remove={() => deleteHoa(id)}
          onGone={() => navigate('/hoas', { replace: true })}
          onCancel={onBack}
        />
      </>
    );
  }
  return (
    <>
      {part === 'invite' ? (
        <InviteAdmin hoaId={id} listKey={listKey} onDone={onBack} />
      ) : part === 'features' ? (
        <HoaFeatures hoaId={id} name={name} hoaKey={listKey} />
      ) : part === 'areas' ? (
        <OwnedAreas areas={areas} />
      ) : (
        <>
          <p className={styles.code}>{joinLink}</p>
          <p className={styles.helper}>Residents use this link to ask to join.</p>
        </>
      )}
      <Button kind="secondary" onPress={onBack}>
        Back
      </Button>
    </>
  );
}

function OwnedAreas({ areas }: { readonly areas: readonly Area[] }) {
  return (
    <>
      {areas.length === 0 ? (
        <p className={styles.intro}>None yet. Link it to a village or a phase.</p>
      ) : (
        <Rows label={TITLES.areas}>
          {areas.map((area) => (
            <Row key={area.id} title={areaLabel(area)} />
          ))}
        </Rows>
      )}
      <ButtonLink kind="secondary" to="/estates">
        Edit in Estates and areas
      </ButtonLink>
    </>
  );
}

function InviteAdmin({
  hoaId,
  listKey,
  onDone,
}: {
  readonly hoaId: string;
  readonly listKey: readonly string[];
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const invite = useMutation({
    mutationFn: inviteFirstAdmin,
    // An invite whose email failed is in the list too, so load it either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
    onSuccess: (_, { email }) => {
      sayDone(`We sent an invite to ${email.trim()}.`);
      onDone();
    },
  });
  const warning = generalError(invite.error, ['email']);

  return (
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
      <Button busy={invite.isPending}>Send invite</Button>
    </form>
  );
}

function Badge({ icon }: { readonly icon: IconName }) {
  return (
    <span className={folderStyles.badge}>
      <TabIcon name={icon} />
    </span>
  );
}
