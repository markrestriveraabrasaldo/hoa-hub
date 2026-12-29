import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows, Stamp } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import {
  AREAS_KEY,
  createEstate,
  createPhase,
  createVillage,
  type Estate,
  fetchEstates,
  fetchVillages,
  inviteEstateAdmin,
  linkHoa,
  type Phase,
  unlinkHoa,
  type Village,
} from './area-api.ts';
import styles from './auth.module.css';
import { type HoaChoice, searchHoas } from './hoa-api.ts';
import { InviteRows } from './invite-rows.tsx';
import { isSearching, SearchPicker } from '../../components/search-picker.tsx';

/** The one form that is open. */
type Open =
  | { readonly form: 'estate' }
  | { readonly form: 'village'; readonly estateId: number | null }
  | { readonly form: 'admin'; readonly estateId: number }
  | { readonly form: 'phase' | 'link' | 'unlink'; readonly areaId: number }
  | null;

interface OpenProps {
  readonly open: Open;
  readonly setOpen: (open: Open) => void;
}

/** Where a Product Owner sets up estates, villages and phases, and says which HOA owns them. */
export function EstatesPage() {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open>(null);
  const estates = useQuery({
    queryKey: [...AREAS_KEY, 'estates'],
    queryFn: ({ signal }) => fetchEstates(signal),
  });
  const villages = useQuery({
    queryKey: [...AREAS_KEY, 'villages', page],
    queryFn: ({ signal }) => fetchVillages(page, signal),
    placeholderData: keepPreviousData,
  });
  const close = (): void => {
    setOpen(null);
  };

  return (
    <DeskPage
      title="Estates and areas"
      summary="Estate › Village › Phase. Each village or phase belongs to at most one HOA."
      action={
        <div className={styles.actions}>
          <Button
            kind="secondary"
            onPress={() => {
              setOpen({ form: 'estate' });
            }}
          >
            New estate
          </Button>
          <Button
            onPress={() => {
              setOpen({ form: 'village', estateId: null });
            }}
          >
            New village
          </Button>
        </div>
      }
    >
      {open?.form === 'estate' ? (
        <Sheet title="New estate">
          <NewArea
            label="Estate name"
            placeholder="e.g. Greenwoods Estate"
            yes="Create estate"
            save={({ name }) => createEstate(name)}
            onDone={close}
          />
        </Sheet>
      ) : null}
      {open?.form === 'village' && open.estateId === null ? (
        <Sheet title="New village">
          <NewArea
            label="Village name"
            placeholder="e.g. Maple Grove"
            yes="Create village"
            save={createVillage}
            onDone={close}
            estates={estates.data?.items ?? []}
          />
        </Sheet>
      ) : null}
      <Loaded query={estates}>
        {(allEstates) => (
          <Loaded query={villages}>
            {({ items, total }) => (
              <>
                {total === 0 && allEstates.total === 0 ? (
                  <p className={styles.intro}>There are no estates or villages yet.</p>
                ) : null}
                {groupByEstate(items).map(({ estate, inside }) => (
                  <Sheet key={estate?.id ?? 0} title={estate?.name ?? 'No estate'}>
                    <Rows label={`Villages, ${estate?.name ?? 'no estate'}`}>
                      {inside.map((village) => (
                        <VillageRow
                          key={village.id}
                          village={village}
                          open={open}
                          setOpen={setOpen}
                        />
                      ))}
                    </Rows>
                    {estate === null ? null : (
                      <>
                        <AddVillage estate={estate} open={open} setOpen={setOpen} />
                        {allEstates.items
                          .filter(({ id }) => id === estate.id)
                          .map((details) => (
                            <EstateAdmins
                              key={details.id}
                              estate={details}
                              open={open}
                              setOpen={setOpen}
                            />
                          ))}
                      </>
                    )}
                  </Sheet>
                ))}
                {allEstates.items
                  .filter(({ villageCount }) => villageCount === 0)
                  .map((estate) => (
                    <Sheet key={estate.id} title={estate.name}>
                      <p className={styles.intro}>No villages yet.</p>
                      <AddVillage estate={estate} open={open} setOpen={setOpen} />
                      <EstateAdmins estate={estate} open={open} setOpen={setOpen} />
                    </Sheet>
                  ))}
                <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
              </>
            )}
          </Loaded>
        )}
      </Loaded>
    </DeskPage>
  );
}

/** Adds a village to one estate: the button, and then the form in its place. */
function AddVillage({
  estate,
  open,
  setOpen,
}: { readonly estate: { readonly id: number; readonly name: string } } & OpenProps) {
  if (open?.form === 'village' && open.estateId === estate.id) {
    return (
      <NewArea
        label="Village name"
        placeholder="e.g. Maple Grove"
        yes="Create village"
        save={({ name }) => createVillage({ name, estateId: estate.id })}
        onDone={() => {
          setOpen(null);
        }}
      />
    );
  }
  return (
    <div className={styles.actions}>
      <Button
        kind="secondary"
        label={`Add village to ${estate.name}`}
        onPress={() => {
          setOpen({ form: 'village', estateId: estate.id });
        }}
      >
        Add village
      </Button>
    </div>
  );
}

/** Who runs an estate's gates: how many there are, who was asked, and a way to ask someone. */
function EstateAdmins({ estate, open, setOpen }: { readonly estate: Estate } & OpenProps) {
  const queryClient = useQueryClient();
  const close = (): void => {
    setOpen(null);
  };
  const invite = useMutation({
    mutationFn: inviteEstateAdmin,
    // An invite whose email failed is in the list too, so load it either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: AREAS_KEY }),
    onSuccess: close,
  });
  const { id, name, adminCount, adminInvites } = estate;
  const isOpen = open?.form === 'admin' && open.estateId === id;
  const warning = generalError(invite.error, ['email']);

  return (
    <>
      <Rows label={`Estate Admins of ${name}`}>
        <Row
          title={estateAdminsOf(adminCount)}
          {...(adminCount === 0
            ? { line: 'The estate has no outer gates until its association joins.' }
            : {})}
          end={
            isOpen ? undefined : (
              <Button
                kind="secondary"
                label={`Invite an Estate Admin to ${name}`}
                onPress={() => {
                  setOpen({ form: 'admin', estateId: id });
                }}
              >
                Invite Estate Admin
              </Button>
            )
          }
        />
      </Rows>
      {isOpen ? (
        <form
          className={styles.form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const email = textOf(new FormData(event.currentTarget), 'email');
            invite.mutate({ estateId: id, email });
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
          <FormButtons yes="Send invite" busy={invite.isPending} onCancel={close} />
        </form>
      ) : null}
      {adminInvites.length === 0 ? null : (
        <InviteRows
          invites={adminInvites}
          sendAgain={({ email }) => inviteEstateAdmin({ estateId: id, email })}
          listKey={AREAS_KEY}
        />
      )}
    </>
  );
}

function estateAdminsOf(count: number): string {
  if (count === 0) {
    return 'No Estate Admin yet';
  }
  return count === 1 ? '1 Estate Admin' : `${String(count)} Estate Admins`;
}

function VillageRow({ village, open, setOpen }: { readonly village: Village } & OpenProps) {
  const { id, name, hoa, phases } = village;
  const somePhaseIsOwned = phases.some((phase) => phase.hoa !== null);
  const close = (): void => {
    setOpen(null);
  };
  return (
    <Row
      title={name}
      {...ownerLine(village)}
      end={
        <>
          <Button
            kind="secondary"
            label={`Add phase to ${name}`}
            onPress={() => {
              setOpen({ form: 'phase', areaId: id });
            }}
          >
            Add phase
          </Button>
          {/* With one phase linked, the village can no longer go to an HOA as a whole. */}
          {somePhaseIsOwned ? null : <Owner area={{ id, name, hoa }} setOpen={setOpen} />}
        </>
      }
      below={
        <>
          {open?.form === 'phase' && open.areaId === id ? (
            <NewArea
              label="Phase name"
              placeholder="e.g. Phase 1"
              hint={
                hoa !== null && phases.length === 0
                  ? `Lots that are already in ${name} will each need a phase, picked by an admin of ${hoa.name}.`
                  : undefined
              }
              yes="Create phase"
              save={(input) => createPhase({ villageId: id, name: input.name })}
              onDone={close}
            />
          ) : null}
          <OwnerForm area={{ id, name, hoa }} open={open} setOpen={setOpen} />
          {phases.length === 0 ? null : (
            <div className={styles.inside}>
              <Rows label={`Phases of ${name}`}>
                {phases.map((phase) => (
                  <Row
                    key={phase.id}
                    title={phase.name}
                    {...ownerLine({ hoa: phase.hoa ?? hoa, phases: [] })}
                    end={hoa === null ? <Owner area={phase} setOpen={setOpen} /> : undefined}
                    below={<OwnerForm area={phase} open={open} setOpen={setOpen} />}
                  />
                ))}
              </Rows>
            </div>
          )}
        </>
      }
    />
  );
}

/** Who owns it. Nothing when nobody does, because the stamp says so. */
function ownerLine({ hoa, phases }: Pick<Village, 'hoa' | 'phases'>): { readonly line?: string } {
  if (hoa !== null) {
    return { line: hoa.name };
  }
  return phases.some((phase) => phase.hoa !== null) ? { line: 'Linked by phase' } : {};
}

/** The stamp and the button for who owns an area. */
function Owner({ area, setOpen }: { readonly area: Phase } & Pick<OpenProps, 'setOpen'>) {
  const isLinked = area.hoa !== null;
  return (
    <>
      {isLinked ? null : <Stamp kind="waiting">Not linked</Stamp>}
      <Button
        kind="secondary"
        label={`${isLinked ? 'Unlink' : 'Link'} HOA, ${area.name}`}
        onPress={() => {
          setOpen({ form: isLinked ? 'unlink' : 'link', areaId: area.id });
        }}
      >
        {isLinked ? 'Unlink HOA' : 'Link HOA'}
      </Button>
    </>
  );
}

function OwnerForm({ area, open, setOpen }: { readonly area: Phase } & OpenProps) {
  const queryClient = useQueryClient();
  const onSuccess = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: AREAS_KEY });
    await queryClient.invalidateQueries({ queryKey: ['hoas'] });
    setOpen(null);
  };
  const [picked, setPicked] = useState<HoaChoice | null>(null);
  const link = useMutation({ mutationFn: linkHoa, onSuccess });
  const unlink = useMutation({ mutationFn: unlinkHoa, onSuccess });
  if (open === null || !('areaId' in open) || open.areaId !== area.id) {
    return null;
  }

  if (open.form === 'unlink' && area.hoa !== null) {
    const warning = generalError(unlink.error, []);
    return (
      <>
        <AskFirst
          question={`Unlink ${area.hoa.name} from ${area.name}? Its lots here will have no village or phase until the HOA has one for them again.`}
          yes="Unlink"
          busy={unlink.isPending}
          onYes={() => {
            unlink.mutate(area.id);
          }}
          onNo={() => {
            setOpen(null);
          }}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
      </>
    );
  }
  if (open.form !== 'link') {
    return null;
  }
  const warning = generalError(link.error, ['hoaId']);
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSearching()) {
          link.mutate({ areaId: area.id, hoaId: picked?.id });
        }
      }}
    >
      <SearchPicker
        searchLabel="Find the HOA"
        placeholder="HOA name"
        hint="It is not listed? Create it under HOAs first."
        legend={`HOA that owns ${area.name}`}
        name="hoaId"
        nouns={['HOA', 'HOAs']}
        queryKey={['hoas', 'search']}
        find={searchHoas}
        picked={picked}
        onPick={setPicked}
        error={fieldError(link.error, 'hoaId')}
      />
      {warning === null ? null : <Warning>{warning}</Warning>}
      <FormButtons
        yes="Link HOA"
        busy={link.isPending}
        onCancel={() => {
          setOpen(null);
        }}
      />
    </form>
  );
}

interface NewAreaProps {
  readonly label: string;
  readonly placeholder: string;
  readonly hint?: string | undefined;
  readonly yes: string;
  readonly save: (input: { name: string; estateId: number | null }) => Promise<void>;
  readonly onDone: () => void;
  /** For a village: the estates it can be in. */
  readonly estates?: readonly { readonly id: number; readonly name: string }[];
}

/** Names a new estate, village or phase. */
function NewArea({ label, placeholder, hint, yes, save, onDone, estates }: NewAreaProps) {
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: AREAS_KEY });
      onDone();
    },
  });
  const warning = generalError(create.error, ['name', 'estateId']);
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const picked = textOf(form, 'estateId');
        create.mutate({
          name: textOf(form, 'name'),
          estateId: picked === '' ? null : Number(picked),
        });
      }}
    >
      {estates === undefined ? null : (
        <ChoiceField
          label="Estate"
          name="estateId"
          choices={[
            { value: '', label: 'No estate' },
            ...estates.map(({ id, name }) => ({ value: String(id), label: name })),
          ]}
          error={fieldError(create.error, 'estateId')}
        />
      )}
      <TextField
        label={label}
        name="name"
        type="text"
        autoComplete="off"
        placeholder={placeholder}
        {...(hint === undefined ? {} : { hint })}
        error={fieldError(create.error, 'name')}
      />
      {warning === null ? null : <Warning>{warning}</Warning>}
      <FormButtons yes={yes} busy={create.isPending} onCancel={onDone} />
    </form>
  );
}

function FormButtons({
  yes,
  busy,
  onCancel,
}: {
  readonly yes: string;
  readonly busy: boolean;
  readonly onCancel: () => void;
}): ReactNode {
  return (
    <div className={styles.choices}>
      <Button busy={busy}>{yes}</Button>
      <Button kind="secondary" onPress={onCancel}>
        Cancel
      </Button>
    </div>
  );
}

/** The backend lists villages estate by estate, so each estate is one run of the list. */
function groupByEstate(
  villages: readonly Village[],
): { estate: Village['estate']; inside: Village[] }[] {
  const groups: { estate: Village['estate']; inside: Village[] }[] = [];
  for (const village of villages) {
    const last = groups.at(-1);
    if (last !== undefined && last.estate?.id === village.estate?.id) {
      last.inside.push(village);
    } else {
      groups.push({ estate: village.estate, inside: [village] });
    }
  }
  return groups;
}
