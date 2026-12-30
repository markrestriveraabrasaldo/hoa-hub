import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Folder } from '../../components/folder.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, RowButton, Rows } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import {
  AREAS_KEY,
  createEstate,
  createVillage,
  deleteEstate,
  type Estate,
  fetchEstates,
  fetchVillages,
  inviteEstateAdmin,
  type Village,
} from './area-api.ts';
import areaStyles from './area.module.css';
import styles from './auth.module.css';
import { DeleteButton, DeleteQuestion } from './delete-unused.tsx';
import { InviteRows } from './invite-rows.tsx';
import { FormButtons, NewArea } from './new-area.tsx';
import { Badge, OpenPhase, OpenVillage } from './open-area.tsx';

const AFTER_VILLAGE = 'Add its phases if it has any, then create its HOA under HOAs.';

/** The one form that is open in the list. An open village has its own. */
type Open =
  | { readonly form: 'estate' }
  | { readonly form: 'village'; readonly estateId: number | null }
  | { readonly form: 'admin' | 'delete-estate'; readonly estateId: number }
  | null;

interface OpenProps {
  readonly open: Open;
  readonly setOpen: (open: Open) => void;
}

/** The village that was pressed, and then maybe one of its phases. */
interface Picked {
  readonly villageId: number;
  readonly phaseId: number | null;
}

/** Where a Product Owner sets up estates, villages and phases, and says which HOA owns them. */
export function EstatesPage() {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  // Its row, to go back to.
  const opener = useRef<HTMLButtonElement>(null);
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
  const closeVillage = (): void => {
    setPicked(null);
    opener.current?.focus();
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
            <WithDrawer
              beside={
                villages.length === 0 ? null : (
                  <OpenArea
                    village={villages.find(({ id }) => id === picked?.villageId)}
                    phaseId={picked?.phaseId ?? null}
                    setPicked={setPicked}
                    onClose={closeVillage}
                  />
                )
              }
            >
              {cardsOf(estates, villages, page * PAGE_SIZE >= total).map(({ estate, inside }) => (
                <Folder
                  key={estate?.id ?? 0}
                  title={estate?.name ?? 'No estate'}
                  isLoose={estate === null}
                >
                  {inside.length === 0 ? (
                    <p className={areaStyles.empty}>No villages yet.</p>
                  ) : (
                    <Rows label={`Villages, ${estate?.name ?? 'no estate'}`}>
                      {inside.map((village) => (
                        <VillageRow
                          key={village.id}
                          village={village}
                          isPicked={village.id === picked?.villageId}
                          onPress={(button) => {
                            opener.current = button;
                            setPicked({ villageId: village.id, phaseId: null });
                          }}
                        />
                      ))}
                    </Rows>
                  )}
                  {estates
                    .filter(({ id }) => id === estate?.id)
                    .map((details) => (
                      <EstateFoot key={details.id} estate={details} open={open} setOpen={setOpen} />
                    ))}
                </Folder>
              ))}
              <Pager
                page={page}
                pageSize={PAGE_SIZE}
                total={total}
                onPage={(next) => {
                  setPicked(null);
                  setPage(next);
                }}
              />
            </WithDrawer>
          </>
        )}
      </Loaded>
    </DeskPage>
  );
}

/** The village or phase that was pressed, or what to press. */
function OpenArea({
  village,
  phaseId,
  setPicked,
  onClose,
}: {
  readonly village: Village | undefined;
  readonly phaseId: number | null;
  readonly setPicked: (picked: Picked) => void;
  readonly onClose: () => void;
}) {
  if (village === undefined) {
    return <DrawerHint>Press a village to see its HOA and its phases.</DrawerHint>;
  }
  const phase = village.phases.find(({ id }) => id === phaseId);
  const open = (id: number | null) => {
    setPicked({ villageId: village.id, phaseId: id });
  };
  return (
    <Drawer
      label={phase === undefined ? village.name : `${phase.name} of ${village.name}`}
      onClose={onClose}
    >
      {phase === undefined ? (
        <OpenVillage key={village.id} village={village} onPhase={open} onGone={onClose} />
      ) : (
        <OpenPhase
          key={phase.id}
          phase={phase}
          village={village}
          onBack={() => {
            open(null);
          }}
        />
      )}
    </Drawer>
  );
}

/** The end of a folder: who runs the estate's gates, and what can be added to it. */
function EstateFoot({ estate, open, setOpen }: { readonly estate: Estate } & OpenProps) {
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
  const form = open !== null && 'estateId' in open && open.estateId === id ? open.form : null;
  const warning = generalError(invite.error, ['email']);

  return (
    <>
      <div className={areaStyles.admins}>
        <TabIcon name="person" />
        <p>{estateAdminsOf(adminCount)}</p>
        {form === null ? (
          <div className={areaStyles.adds}>
            <Button
              kind="quiet"
              label={`Invite an Estate Admin to ${name}`}
              onPress={() => {
                setOpen({ form: 'admin', estateId: id });
              }}
            >
              Invite
            </Button>
            <Button
              kind="quiet"
              label={`Add village to ${name}`}
              onPress={() => {
                setOpen({ form: 'village', estateId: id });
              }}
            >
              Add village
            </Button>
            {villageCount > 0 || adminCount > 0 ? null : (
              <DeleteButton
                name={name}
                kind="quiet"
                onPress={() => {
                  setOpen({ form: 'delete-estate', estateId: id });
                }}
              />
            )}
          </div>
        ) : null}
      </div>
      {adminCount === 0 ? (
        <p className={styles.helper}>The estate has no outer gates until its association joins.</p>
      ) : null}
      {form === 'village' ? (
        <NewArea
          label="Village name"
          placeholder="e.g. Maple Grove"
          next={AFTER_VILLAGE}
          yes="Create village"
          save={(input) => createVillage({ name: input.name, estateId: id })}
          onDone={close}
        />
      ) : null}
      {form === 'delete-estate' ? (
        <DeleteQuestion
          name={name}
          also={adminInvites.length === 0 ? '' : 'Its open invites will stop working.'}
          remove={() => deleteEstate(id)}
          onGone={close}
          onCancel={close}
        />
      ) : null}
      {form === 'admin' ? (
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

/** One village. Pressing the row opens it, so there is nothing else to press. */
function VillageRow({
  village,
  isPicked,
  onPress,
}: {
  readonly village: Village;
  readonly isPicked: boolean;
  readonly onPress: (button: HTMLButtonElement) => void;
}) {
  const { name, hoa, phases } = village;
  const need = needOf(village);
  return (
    <Row
      title={name}
      start={<Badge icon={need === null ? 'house' : 'link'} />}
      {...(need === null ? { line: hoa?.name ?? 'Linked by phase' } : {})}
      isPicked={isPicked}
      end={
        <RowButton label={`Open ${name}`} isOpen={isPicked} onPress={onPress}>
          {phasesOf(phases.length)}
        </RowButton>
      }
    >
      {need === null ? null : <p className={areaStyles.needs}>{need}</p>}
    </Row>
  );
}

/** What is still to be linked, if anything is. */
function needOf({ hoa, phases }: Village): string | null {
  const free = phases.filter((phase) => phase.hoa === null).length;
  if (hoa !== null || (phases.length > 0 && free === 0)) {
    return null;
  }
  if (free === phases.length) {
    return 'Needs an HOA';
  }
  return free === 1 ? '1 phase needs an HOA' : `${String(free)} phases need an HOA`;
}

function phasesOf(count: number): string {
  if (count === 0) {
    return 'No phases';
  }
  return count === 1 ? '1 phase' : `${String(count)} phases`;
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
