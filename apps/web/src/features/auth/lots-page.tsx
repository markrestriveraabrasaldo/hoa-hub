import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { DeskPage } from '../../components/desk.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Group } from '../../components/group.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Pager } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import { useSettled } from '../../hooks/use-settled.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { addLot, type AdminLot, changeLot, fetchLots, removeLot } from './hoa-api.ts';
import { LotPlan, LotPlate } from './lot-plan.tsx';
import { byPlace, LOTS_KEY, placesQuery, shortNameOf } from './places.ts';

/** With this many places or fewer, all of them are in view to pick from. */
const FEW = 3;

/** The lots of an HOA, drawn phase by phase like a site plan. */
export function LotsPage() {
  const [typed, setTyped] = useState('');
  const [page, setPage] = useState(1);
  const opened = useOpened<number | 'new'>();
  const search = useSettled(typed.trim());
  const lots = useQuery({
    queryKey: [...LOTS_KEY, search, page],
    // Together, so that no lot moves to another heading while someone reaches for it.
    queryFn: async ({ signal, client }) => {
      const [list, places] = await Promise.all([
        fetchLots(search, page, signal),
        client.fetchQuery(placesQuery),
      ]);
      return { ...list, places: places.items };
    },
    placeholderData: keepPreviousData,
  });
  const places = lots.data?.places ?? [];
  // With one village and no phases, there is nothing to tell apart.
  const hasChoice = places.length > 1;
  const titleOf = (place: AdminLot['area']): string => {
    if (!hasChoice) {
      return places[0]?.name ?? 'All lots';
    }
    return place === null ? 'Needs a phase' : shortNameOf(place, places);
  };
  const items = lots.data?.items ?? [];
  const lot = items.find(({ id }) => id === opened.item);

  return (
    <DeskPage
      title="Lots"
      summary="Residents pick their lot from this list when they sign up"
      action={
        <div className={styles.actions}>
          <Button
            onPress={(button) => {
              opened.show('new', button);
            }}
          >
            Add lot
          </Button>
        </div>
      }
    >
      <WithDrawer
        beside={
          opened.item === 'new' ? (
            <Drawer label="Add a lot" onClose={opened.close}>
              <AddLot />
            </Drawer>
          ) : lot !== undefined ? (
            <Drawer label={lot.name} onClose={opened.close}>
              <EditLot
                key={lot.id}
                lot={lot}
                place={hasChoice ? titleOf(lot.area) : null}
                onDone={opened.close}
              />
            </Drawer>
          ) : items.length === 0 ? null : (
            <DrawerHint>
              {hasChoice
                ? 'Press a lot to rename it, move it to another phase or remove it.'
                : 'Press a lot to rename or remove it.'}
            </DrawerHint>
          )
        }
      >
        <TextField
          label="Search lots"
          name="search"
          type="search"
          autoComplete="off"
          placeholder="Lot number or phase"
          onType={(text) => {
            setTyped(text);
            setPage(1);
          }}
        />
        <Loaded query={lots}>
          {({ items: shown, total }) => (
            <div className={styles.groups}>
              {total > 0 ? null : (
                <p className={styles.intro}>
                  {search === ''
                    ? 'No lots yet. Residents cannot sign up until you add some.'
                    : 'No lot matches your search.'}
                </p>
              )}
              {(hasChoice || shown.length === 0
                ? byPlace(shown)
                : [{ place: null, items: shown }]
              ).map((group) => {
                const title = titleOf(group.place);
                return (
                  <Group
                    key={group.place?.id ?? 0}
                    title={title}
                    look={hasChoice && group.place === null ? 'waiting' : 'normal'}
                  >
                    <LotPlan
                      label={`Lots, ${title}`}
                      lots={group.items}
                      pickedId={typeof opened.item === 'number' ? opened.item : null}
                      onPick={({ id }, button) => {
                        opened.show(id, button);
                      }}
                    />
                  </Group>
                );
              })}
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </div>
          )}
        </Loaded>
      </WithDrawer>
    </DeskPage>
  );
}

function AddLot() {
  const queryClient = useQueryClient();
  const add = useMutation({
    mutationFn: addLot,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LOTS_KEY }),
  });
  // Kept for the next lot, which is likely in the same phase.
  const [areaId, setAreaId] = useState<number>();
  const warning = generalError(add.error, ['name', 'areaId']);

  return (
    <>
      <h2 className={styles.opened}>Add a lot</h2>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          add.mutate(
            { name: textOf(new FormData(form), 'name'), areaId },
            {
              // Ready for the next one.
              onSuccess: () => {
                const field = form.elements.namedItem('name');
                if (field instanceof HTMLInputElement) {
                  field.value = '';
                }
              },
            },
          );
        }}
      >
        <TextField
          label="Lot name"
          name="name"
          type="text"
          autoComplete="off"
          placeholder="e.g. Phase 3, Lot 22"
          error={fieldError(add.error, 'name')}
        />
        <PhaseField areaId={areaId} onPick={setAreaId} error={fieldError(add.error, 'areaId')} />
        {warning === null ? null : <Warning>{warning}</Warning>}
        {add.isSuccess ? (
          <Confirmation>{add.variables.name.trim()} is on the list.</Confirmation>
        ) : null}
        <Button busy={add.isPending}>Add lot</Button>
      </form>
    </>
  );
}

function EditLot({
  lot,
  place,
  onDone,
}: {
  readonly lot: AdminLot;
  /** The name of its phase. Left out when there is only one place. */
  readonly place: string | null;
  readonly onDone: () => void;
}) {
  const [isAsking, setIsAsking] = useState(false);
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const finish = async (text: string): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: LOTS_KEY });
    sayDone(text);
    onDone();
  };
  const [areaId, setAreaId] = useState(lot.area?.id);
  const change = useMutation({
    mutationFn: changeLot,
    onSuccess: (_, { name }) => finish(`${name.trim()} is saved.`),
  });
  const remove = useMutation({
    mutationFn: removeLot,
    onSuccess: () => finish(`${lot.name} is off the list.`),
  });
  const busy = change.isPending || remove.isPending;
  const warning = generalError(change.error, ['name', 'areaId']) ?? generalError(remove.error, []);

  return (
    <>
      <LotPlate lot={lot} place={place} />
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          remove.reset();
          change.mutate({
            id: lot.id,
            name: textOf(new FormData(event.currentTarget), 'name'),
            areaId,
          });
        }}
      >
        <TextField
          label="Lot name"
          name="name"
          type="text"
          autoComplete="off"
          defaultValue={lot.name}
          error={fieldError(change.error, 'name')}
        />
        <PhaseField areaId={areaId} onPick={setAreaId} error={fieldError(change.error, 'areaId')} />
        {warning === null ? null : <Warning>{warning}</Warning>}
        {isAsking ? null : <Button busy={busy}>Save</Button>}
      </form>
      {isAsking ? (
        <AskFirst
          question={`Remove ${lot.name} from the list? Residents can no longer pick it.`}
          yes="Remove"
          busy={busy}
          onYes={() => {
            change.reset();
            remove.mutate(lot.id, {
              onSettled: () => {
                setIsAsking(false);
              },
            });
          }}
          onNo={() => {
            setIsAsking(false);
          }}
        />
      ) : (
        <Button
          kind="destructive"
          busy={busy}
          onPress={() => {
            setIsAsking(true);
          }}
        >
          Remove lot
        </Button>
      )}
    </>
  );
}

/** Where a lot is. Shown only when there is something to pick. */
function PhaseField({
  areaId,
  onPick,
  error,
}: {
  readonly areaId: number | undefined;
  readonly onPick: (areaId: number | undefined) => void;
  readonly error: string | undefined;
}) {
  const places = useQuery(placesQuery).data?.items ?? [];
  if (places.length <= 1) {
    return null;
  }
  if (places.length <= FEW) {
    return (
      <RadioField
        legend="Village or phase"
        name="areaId"
        look="tabs"
        choices={places.map((place) => ({
          value: String(place.id),
          label: shortNameOf(place, places),
        }))}
        picked={areaId === undefined ? undefined : String(areaId)}
        onPick={(value) => {
          onPick(Number(value));
        }}
        error={error}
      />
    );
  }
  return (
    <ChoiceField
      label="Village or phase"
      name="areaId"
      choices={[
        { value: '', label: 'Pick from the list' },
        ...places.map(({ id, name }) => ({ value: String(id), label: name })),
      ]}
      initial={areaId === undefined ? '' : String(areaId)}
      onPick={(value) => {
        onPick(value === '' ? undefined : Number(value));
      }}
      error={error}
    />
  );
}
