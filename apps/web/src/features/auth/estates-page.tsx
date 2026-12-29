import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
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
  deleteArea,
  deleteEstate,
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
import { DeleteButton, DeleteQuestion } from './delete-unused.tsx';
import { InviteRows } from './invite-rows.tsx';
import { isSearching, SearchPicker } from '../../components/search-picker.tsx';

const AFTER_VILLAGE = 'Add its phases if it has any, then create its HOA under HOAs.';

/** The one form that is open. */
type Open =
  | { readonly form: 'estate' }
  | { readonly form: 'village'; readonly estateId: number | null }
  | { readonly form: 'admin' | 'delete-estate'; readonly estateId: number }
  | { readonly form: 'phase' | 'link' | 'unlink' | 'delete-area'; readonly areaId: number }
  | null;

interface OpenProps {
  readonly open: Open;
  readonly setOpen: (open: Open) => void;
}

/** Where a Product Owner sets up estates, villages and phases, and says which HOA owns them. */
export function EstatesPage() {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open>(null);
  // Together, so that a card never shows one without the other.
  const areas = useQuery({
    queryKey: [...AREAS_KEY, 'tree', page],
    queryFn: async ({ signal }) => {
      const [estates, villages] = await Promise.all([
        fetchEstates(signal),
        fetchVillages(page, signal),
      ]);
      return { estates: estates.items, villages: villages.items, total: villages.total };
    },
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
            next="Next, add its villages."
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
            next={AFTER_VILLAGE}
            yes="Create village"
            save={createVillage}
            onDone={close}
            estates={areas.data?.estates ?? []}
          />
        </Sheet>
      ) : null}
      <Loaded query={areas}>
        {({ estates, villages, total }) => (
          <>
            {total === 0 && estates.length === 0 ? (
              <p className={styles.intro}>
                There are no estates or villages yet. Start with a village. Make an estate first
                only if several villages share outer gates.
              </p>
            ) : null}
            {cardsOf(estates, villages, page * PAGE_SIZE >= total).map(({ estate, inside }) => (
              <Sheet key={estate?.id ?? 0} title={estate?.name ?? 'No estate'}>
                {inside.length === 0 ? (
                  <p className={styles.intro}>No villages yet.</p>
                ) : (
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
                )}
                {estate === null ? null : (
                  <>
                    <AddVillage estate={estate} open={open} setOpen={setOpen} />
                    {estates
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
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </>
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
        next={AFTER_VILLAGE}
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
  const sayDone = useSayDone();
  const invite = useMutation({
    mutationFn: inviteEstateAdmin,
    // An invite whose email failed is in the list too, so load it either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: AREAS_KEY }),
    onSuccess: (_, { email }) => {
      sayDone(`We sent an invite to ${email.trim()}.`);
      close();
    },
  });
  const { id, name, villageCount, adminCount, adminInvites } = estate;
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
              <>
                <Button
                  kind="secondary"
                  label={`Invite an Estate Admin to ${name}`}
                  onPress={() => {
                    setOpen({ form: 'admin', estateId: id });
                  }}
                >
                  Invite Estate Admin
                </Button>
                {villageCount > 0 || adminCount > 0 ? null : (
                  <DeleteButton
                    name={name}
                    onPress={() => {
                      setOpen({ form: 'delete-estate', estateId: id });
                    }}
                  />
                )}
              </>
            )
          }
        />
      </Rows>
      {open?.form === 'delete-estate' && open.estateId === id ? (
        <DeleteQuestion
          name={name}
          also={adminInvites.length === 0 ? '' : 'Its open invites will stop working.'}
          remove={() => deleteEstate(id)}
          onGone={close}
          onCancel={close}
        />
      ) : null}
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
          {hoa !== null || phases.length > 0 ? null : (
            <DeleteButton
              name={name}
              onPress={() => {
                setOpen({ form: 'delete-area', areaId: id });
              }}
            />
          )}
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
          <DeleteArea id={id} name={name} open={open} setOpen={setOpen} />
          {phases.length === 0 ? null : (
            <div className={styles.inside}>
              <Rows label={`Phases of ${name}`}>
                {phases.map((phase) => (
                  <Row
                    key={phase.id}
                    title={phase.name}
                    {...ownerLine({ hoa: phase.hoa ?? hoa, phases: [] })}
                    end={
                      hoa === null ? (
                        <>
                          <Owner area={phase} setOpen={setOpen} />
                          {phase.hoa === null ? (
                            <DeleteButton
                              name={`${phase.name} of ${name}`}
                              onPress={() => {
                                setOpen({ form: 'delete-area', areaId: phase.id });
                              }}
                            />
                          ) : null}
                        </>
                      ) : undefined
                    }
                    below={
                      <>
                        <OwnerForm area={phase} open={open} setOpen={setOpen} />
                        <DeleteArea
                          id={phase.id}
                          name={`${phase.name} of ${name}`}
                          open={open}
                          setOpen={setOpen}
                        />
                      </>
                    }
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

/** The question under a village or a phase that is about to be deleted. */
function DeleteArea({
  id,
  name,
  open,
  setOpen,
}: { readonly id: number; readonly name: string } & OpenProps) {
  if (open?.form !== 'delete-area' || open.areaId !== id) {
    return null;
  }
  const close = (): void => {
    setOpen(null);
  };
  return (
    <DeleteQuestion name={name} remove={() => deleteArea(id)} onGone={close} onCancel={close} />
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
  const sayDone = useSayDone();
  const finish = async (text: string): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: AREAS_KEY });
    await queryClient.invalidateQueries({ queryKey: ['hoas'] });
    sayDone(text);
    setOpen(null);
  };
  const [picked, setPicked] = useState<HoaChoice | null>(null);
  const link = useMutation({
    mutationFn: linkHoa,
    onSuccess: () => finish(`${area.name} belongs to ${picked?.name ?? 'the HOA'} now.`),
  });
  const unlink = useMutation({
    mutationFn: unlinkHoa,
    onSuccess: () => finish(`${area.name} belongs to no HOA now.`),
  });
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
  /** What to do after this one, said when it is created. */
  readonly next?: string;
  readonly yes: string;
  readonly save: (input: { name: string; estateId: number | null }) => Promise<void>;
  readonly onDone: () => void;
  /** For a village: the estates it can be in. */
  readonly estates?: readonly { readonly id: number; readonly name: string }[];
}

/** Names a new estate, village or phase. */
function NewArea({ label, placeholder, hint, next, yes, save, onDone, estates }: NewAreaProps) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const create = useMutation({
    mutationFn: save,
    onSuccess: async (_, { name }) => {
      await queryClient.invalidateQueries({ queryKey: AREAS_KEY });
      sayDone(`${name.trim()} is created.${next === undefined ? '' : ` ${next}`}`);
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

interface Card {
  /** Empty for the villages with no estate. */
  readonly estate: Village['estate'];
  readonly inside: readonly Village[];
}

/**
 * One card for each estate, by name, and then one for the villages with no
 * estate. An estate has its place from the start: its first village does not
 * move it. `villages` is one page of a list in the same order, and an estate
 * without any comes on the page of the estate after it.
 */
function cardsOf(
  estates: readonly Estate[],
  villages: readonly Village[],
  isLastPage: boolean,
): readonly Card[] {
  const cards: Card[] = [];
  const addEmptyBefore = (end: number): void => {
    const before = estates.slice(0, end);
    const start = before.findLastIndex(({ villageCount }) => villageCount > 0) + 1;
    cards.push(...before.slice(start).map((estate) => ({ estate, inside: [] })));
  };
  for (const { estate, inside } of groupByEstate(villages)) {
    const index = estates.findIndex(({ id }) => id === estate?.id);
    addEmptyBefore(estate === null ? estates.length : Math.max(index, 0));
    cards.push({ estate, inside });
  }
  if (isLastPage && villages.at(-1)?.estate !== null) {
    addEmptyBefore(estates.length);
  }
  return cards;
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
