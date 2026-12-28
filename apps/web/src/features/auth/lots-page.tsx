import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { FormRow, Pager, Row, Rows } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useSettled } from '../../hooks/use-settled.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { addLot, fetchLots, type Lot, removeLot, renameLot } from './hoa-api.ts';

const LOTS_KEY = ['lots'];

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
                        end={
                          <Button
                            kind="secondary"
                            label={`Edit ${lot.name}`}
                            onPress={() => {
                              setEditing(lot.id);
                            }}
                          >
                            Edit
                          </Button>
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
  const warning = generalError(add.error, ['name']);

  return (
    <Sheet title="Add a lot">
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          add.mutate(textOf(new FormData(form), 'name'), {
            // Ready for the next one.
            onSuccess: () => {
              form.reset();
            },
          });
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
        {warning === null ? null : <Warning>{warning}</Warning>}
        {add.isSuccess ? <Confirmation>{add.variables.trim()} is on the list.</Confirmation> : null}
        <Button busy={add.isPending}>Add lot</Button>
      </form>
    </Sheet>
  );
}

function EditLot({ lot, onDone }: { readonly lot: Lot; readonly onDone: () => void }) {
  const queryClient = useQueryClient();
  const onSuccess = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: LOTS_KEY });
    onDone();
  };
  const rename = useMutation({ mutationFn: renameLot, onSuccess });
  const remove = useMutation({ mutationFn: removeLot, onSuccess });
  const busy = rename.isPending || remove.isPending;
  const warning = generalError(rename.error, ['name']) ?? generalError(remove.error, []);

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        remove.reset();
        rename.mutate({ id: lot.id, name: textOf(new FormData(event.currentTarget), 'name') });
      }}
    >
      <TextField
        label="Lot name"
        name="name"
        type="text"
        autoComplete="off"
        defaultValue={lot.name}
        error={fieldError(rename.error, 'name')}
      />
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
            rename.reset();
            remove.mutate(lot.id);
          }}
        >
          Remove lot
        </Button>
      </div>
    </form>
  );
}
