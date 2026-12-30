import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { CheckList } from '../../components/check-list.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Initials } from '../../components/id-card.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Pager, RowButton } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import type { Opened } from '../../hooks/use-opened.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './gate-pass.module.css';
import gateStyles from './gate-list.module.css';
import {
  type AdminGate,
  coveredBy,
  fetchGateChoices,
  fetchGates,
  type GateInput,
  type GateKind,
  saveGate,
} from './gates-api.ts';

/** The kinds of gate an estate has. */
const KINDS: Readonly<Record<GateKind, { readonly label: string; readonly line: string }>> = {
  outer: { label: 'Outer gate', line: 'At the edge of the estate, before the village gates.' },
  village: { label: 'Shared gate', line: 'The gate of a village that several HOAs share.' },
};

// Under `members`, so the guards here are loaded again when one is removed from the HOA.
const GATES_KEY = ['members', 'gates'];

interface OwnerProps {
  /** For an estate's gates, and not an HOA's. */
  readonly isEstate: boolean;
}

interface GateListProps extends OwnerProps {
  /** The id of a gate, or the form that adds one. */
  readonly opened: Opened<number | 'new'>;
}

/** How many guards have their initials on a gate. Their names are beside them, all of them. */
const FACES = 4;

const gatesQuery = (page: number) =>
  queryOptions({
    queryKey: [...GATES_KEY, page],
    queryFn: ({ signal }) => fetchGates(page, signal),
    placeholderData: keepPreviousData,
  });

/** The names of the gates each guard works at, by the guard's id. Left out until they are known. */
export function useGatesOfGuards(): ReadonlyMap<number, readonly string[]> | undefined {
  const { data } = useQuery(gatesQuery(1));
  // With more than a page of gates, saying nothing is better than saying half.
  if (data === undefined || data.total > data.items.length) {
    return undefined;
  }
  const gatesOf = new Map<number, string[]>();
  for (const { name, guards } of data.items) {
    for (const { id } of guards) {
      gatesOf.set(id, [...(gatesOf.get(id) ?? []), name]);
    }
  }
  return gatesOf;
}

/** The gates of an HOA or an estate: what each covers and which guards work there. */
export function GateList({ isEstate, opened }: GateListProps) {
  const [page, setPage] = useState(1);
  const gates = useQuery(gatesQuery(page));
  const items = gates.data?.items ?? [];
  const gate = items.find(({ id }) => id === opened.item);

  return (
    <WithDrawer
      beside={
        opened.item === 'new' || gate !== undefined ? (
          <Drawer label={gate?.name ?? 'Add a gate'} onClose={opened.close}>
            <h2 className={styles.opened}>{gate?.name ?? 'Add a gate'}</h2>
            <EditGate
              key={gate?.id ?? 0}
              gate={gate ?? null}
              isEstate={isEstate}
              onDone={opened.close}
            />
          </Drawer>
        ) : items.length === 0 ? null : (
          <DrawerHint>
            Press a gate to change its name, what it covers and who works there.
          </DrawerHint>
        )
      }
    >
      <Loaded query={gates}>
        {({ items: shown, total }) => (
          <div className={styles.form}>
            {total === 0 ? <p className={styles.intro}>No gates yet.</p> : null}
            <ul aria-label="Gates" className={gateStyles.gates}>
              {shown.map((one) => (
                <GateCard
                  key={one.id}
                  gate={one}
                  isEstate={isEstate}
                  isPicked={one.id === gate?.id}
                  onPress={(button) => {
                    opened.show(one.id, button);
                  }}
                />
              ))}
            </ul>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </div>
        )}
      </Loaded>
      <p className={styles.helper}>
        {isEstate
          ? 'Village gates belong to each HOA and are managed by its HOA Admins.'
          : 'A gate can only cover areas your HOA owns. Gates shared with other HOAs belong to the estate.'}
      </p>
    </WithDrawer>
  );
}

function GateCard({
  gate,
  isEstate,
  isPicked,
  onPress,
}: OwnerProps & {
  readonly gate: AdminGate;
  readonly isPicked: boolean;
  readonly onPress: (button: HTMLButtonElement) => void;
}) {
  const covered = coveredBy(gate);
  return (
    <li className={isPicked ? `${gateStyles.gate} ${gateStyles.picked}` : gateStyles.gate}>
      <GateDrawing />
      <div className={gateStyles.about}>
        <div className={gateStyles.head}>
          <div>
            <h2 className={gateStyles.name}>{gate.name}</h2>
            {isEstate ? <p className={styles.helper}>{KINDS[gate.kind].label}</p> : null}
          </div>
          <RowButton label={`Open ${gate.name}`} isOpen={isPicked} onPress={onPress} />
        </div>
        {covered.length === 0 ? (
          <p className={gateStyles.missing}>Covers nothing yet</p>
        ) : (
          <ul aria-label={`What ${gate.name} covers`} className={gateStyles.covers}>
            {covered.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        )}
        {gate.guards.length === 0 ? (
          <p className={gateStyles.missing}>No guards yet</p>
        ) : (
          <div className={gateStyles.guards}>
            <span className={gateStyles.faces}>
              {gate.guards.slice(0, FACES).map(({ id, name }) => (
                <Initials key={id} name={name} />
              ))}
            </span>
            <p>{gate.guards.map(({ name }) => name).join(', ')}</p>
          </div>
        )}
      </div>
    </li>
  );
}

/** Two leaves between two posts. They swing open under the mouse, and while the gate is open beside the list. */
function GateDrawing() {
  return (
    <svg aria-hidden="true" viewBox="0 0 236 52" className={gateStyles.drawing}>
      <path className={gateStyles.post} d="M14 52V8h14v44M208 52V8h14v44M10 8h22M204 8h22" />
      <path
        className={gateStyles.left}
        d="M30 52V24Q74 20 117 10V52M30 44H117M44 52V23M58 52V22M72 52V20M88 52V17M102 52V14"
      />
      <path
        className={gateStyles.right}
        d="M206 52V24Q162 20 119 10V52M206 44H119M192 52V23M178 52V22M164 52V20M148 52V17M134 52V14"
      />
    </svg>
  );
}

function EditGate({
  gate,
  isEstate,
  onDone,
}: OwnerProps & {
  readonly gate: AdminGate | null;
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const choices = useQuery({
    queryKey: [...GATES_KEY, 'choices'],
    queryFn: ({ signal }) => fetchGateChoices(signal),
  });
  const sayDone = useSayDone();
  const save = useMutation({
    mutationFn: saveGate,
    onSuccess: async (_, { name }) => {
      await queryClient.invalidateQueries({ queryKey: GATES_KEY });
      sayDone(`${name.trim()} is saved.`);
      onDone();
    },
  });
  const warning = generalError(save.error, ['name', 'kind', 'areaIds', 'guardIds']);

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
            hint="Use the same name as on the map, so visitors see the way from this gate."
            {...(gate === null ? {} : { defaultValue: gate.name })}
            error={fieldError(save.error, 'name')}
          />
          {isEstate ? (
            <RadioField
              legend="Kind of gate"
              name="kind"
              look="list"
              choices={Object.entries(KINDS).map(([value, kind]) => ({ value, ...kind }))}
              initial={gate?.kind ?? 'outer'}
              error={fieldError(save.error, 'kind')}
            />
          ) : null}
          {areas.length === 0 ? (
            <Warning>
              {isEstate
                ? 'Your estate has no village yet, so a gate has nothing to cover. Ask hoa-hub support to add one.'
                : 'Your HOA owns no village or phase yet, so a gate has nothing to cover. Ask hoa-hub support to link one.'}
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
          <Button busy={save.isPending}>Save gate</Button>
        </form>
      )}
    </Loaded>
  );
}

function inputOf(form: FormData): GateInput {
  const kind = textOf(form, 'kind');
  return {
    ...(kind === '' ? {} : { kind }),
    name: textOf(form, 'name'),
    areaIds: form.getAll('areaIds').map(Number),
    guardIds: form.getAll('guardIds').map(Number),
  };
}

function choicesFrom(items: readonly { readonly id: number; readonly name: string }[]) {
  return items.map(({ id, name }) => ({ value: String(id), label: name }));
}
