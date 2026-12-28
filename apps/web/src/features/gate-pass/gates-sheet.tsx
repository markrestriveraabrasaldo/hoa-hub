import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { CheckList } from '../../components/check-list.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { FormRow, Pager, Row, Rows } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './gate-pass.module.css';
import {
  type AdminGate,
  coverageOf,
  fetchGateChoices,
  fetchGates,
  type GateInput,
  saveGate,
} from './gates-api.ts';

// Under `members`, so the guards here are loaded again when one is removed from the HOA.
const GATES_KEY = ['members', 'gates'];

/** The HOA's gates: what each covers and which guards work there. */
export function GatesSheet() {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const gates = useQuery({
    queryKey: [...GATES_KEY, page],
    queryFn: ({ signal }) => fetchGates(page, signal),
    placeholderData: keepPreviousData,
  });
  const close = (): void => {
    setEditing(null);
  };

  return (
    <Sheet title="Gates">
      <Loaded query={gates}>
        {({ items, total }) => (
          <>
            {total === 0 ? <p className={styles.intro}>No gates yet.</p> : null}
            <Rows label="Gates">
              {items.map((gate) =>
                gate.id === editing ? (
                  <FormRow key={gate.id}>
                    <EditGate gate={gate} onDone={close} />
                  </FormRow>
                ) : (
                  <Row
                    key={gate.id}
                    title={gate.name}
                    line={`${coverageOf(gate)} · ${guardsOf(gate)}`}
                    end={
                      <Button
                        kind="secondary"
                        label={`Edit ${gate.name}`}
                        onPress={() => {
                          setEditing(gate.id);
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
      {editing === 'new' ? (
        <EditGate gate={null} onDone={close} />
      ) : (
        <Button
          kind="secondary"
          onPress={() => {
            setEditing('new');
          }}
        >
          Add gate
        </Button>
      )}
      <p className={styles.helper}>
        A gate can only cover areas your HOA owns. Gates shared with other HOAs belong to the
        estate.
      </p>
    </Sheet>
  );
}

function EditGate({
  gate,
  onDone,
}: {
  readonly gate: AdminGate | null;
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const choices = useQuery({
    queryKey: [...GATES_KEY, 'choices'],
    queryFn: ({ signal }) => fetchGateChoices(signal),
  });
  const save = useMutation({
    mutationFn: saveGate,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: GATES_KEY });
      onDone();
    },
  });
  const warning = generalError(save.error, ['name', 'areaIds', 'guardIds']);

  return (
    <Loaded query={choices}>
      {({ areas, guards }) => (
        <form
          className={styles.form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate({ id: gate?.id ?? null, ...inputOf(new FormData(event.currentTarget)) });
          }}
        >
          <TextField
            label="Gate name"
            name="name"
            type="text"
            autoComplete="off"
            placeholder="e.g. North Gate"
            {...(gate === null ? {} : { defaultValue: gate.name })}
            error={fieldError(save.error, 'name')}
          />
          {areas.length === 0 ? (
            <Warning>
              Your HOA owns no village or phase yet, so a gate has nothing to cover. Ask hoa-hub
              support to link one.
            </Warning>
          ) : (
            <CheckList
              legend="Covers"
              name="areaIds"
              choices={choicesFrom(areas)}
              initial={gate?.areas.map(({ id }) => String(id)) ?? []}
              error={fieldError(save.error, 'areaIds')}
            />
          )}
          {guards.length === 0 ? (
            <p className={styles.helper}>You can add guards once they accept their invite.</p>
          ) : (
            <CheckList
              legend="Guards who work here"
              name="guardIds"
              choices={choicesFrom(guards)}
              initial={gate?.guards.map(({ id }) => String(id)) ?? []}
              error={fieldError(save.error, 'guardIds')}
            />
          )}
          {warning === null ? null : <Warning>{warning}</Warning>}
          <div className={styles.choices}>
            <Button busy={save.isPending}>Save gate</Button>
            <Button kind="secondary" onPress={onDone}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Loaded>
  );
}

function inputOf(form: FormData): GateInput {
  return {
    name: textOf(form, 'name'),
    areaIds: form.getAll('areaIds').map(Number),
    guardIds: form.getAll('guardIds').map(Number),
  };
}

function choicesFrom(items: readonly { readonly id: number; readonly name: string }[]) {
  return items.map(({ id, name }) => ({ value: String(id), label: name }));
}

function guardsOf({ guards }: AdminGate): string {
  return guards.length === 0
    ? 'no guards yet'
    : `guards: ${guards.map(({ name }) => name).join(', ')}`;
}
