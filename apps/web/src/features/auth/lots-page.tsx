import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useState } from 'react';
import { ChoiceField } from '../../components/choice-field.tsx';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { FormRow, Pager, Row, Rows, Stamp } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useSettled } from '../../hooks/use-settled.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { addLot, type AdminLot, changeLot, fetchLots, fetchPlaces, removeLot } from './hoa-api.ts';

const LOTS_KEY = ['lots'];

const placesQuery = queryOptions({
  queryKey: [...LOTS_KEY, 'areas'],
  queryFn: ({ signal }) => fetchPlaces(signal),
});

export function LotsPage() {
  const [typed, setTyped] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<number | null>(null);
  const search = useSettled(typed.trim());
  const lots = useQuery({
    queryKey: [...LOTS_KEY, search, page],
    queryFn: ({ signal }) => fetchLots(search, page, signal),
    placeholderData: keepPreviousData,
  });

  // With one village and no phases, saying so beside every lot tells nothing.
  const hasChoice = (useQuery(placesQuery).data?.total ?? 0) > 1;

  return (
    <DeskPage title="Lots" summary="Residents pick their lot from this list when they sign up">
      <Sheets>
        <AddLot />
        <Sheet title="Your HOA's lots">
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
            {({ items, total }) => (
              <>
                {total > 0 ? null : (
                  <p className={styles.intro}>
                    {search === ''
                      ? 'No lots yet. Residents cannot sign up until you add some.'
                      : 'No lot matches your search.'}
                  </p>
                )}
                <Rows label="Lots">
                  {items.map((lot) =>
                    lot.id === editing ? (
                      <FormRow key={lot.id}>
                        <EditLot
                          lot={lot}
                          onDone={() => {
                            setEditing(null);
                          }}
                        />
                      </FormRow>
                    ) : (
                      <Row
                        key={lot.id}
                        title={lot.name}
                        {...(hasChoice && lot.area !== null ? { line: lot.area.name } : {})}
                        end={
                          <>
                            {hasChoice && lot.area === null ? (
                              <Stamp kind="waiting">Needs a phase</Stamp>
                            ) : null}
                            <Button
                              kind="secondary"
                              label={`Edit ${lot.name}`}
                              onPress={() => {
                                setEditing(lot.id);
                              }}
                            >
                              Edit
                            </Button>
                          </>
                        }
                      />
                    ),
                  )}
                </Rows>
                <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
              </>
            )}
          </Loaded>
        </Sheet>
      </Sheets>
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
    <Sheet title="Add a lot">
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
    </Sheet>
  );
}

function EditLot({ lot, onDone }: { readonly lot: AdminLot; readonly onDone: () => void }) {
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
      <div className={styles.choices}>
        <Button busy={busy}>Save</Button>
        <Button kind="secondary" onPress={onDone}>
          Cancel
        </Button>
        <Button
          kind="destructive"
          busy={busy}
          onPress={() => {
            change.reset();
            remove.mutate(lot.id);
          }}
        >
          Remove lot
        </Button>
      </div>
    </form>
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
