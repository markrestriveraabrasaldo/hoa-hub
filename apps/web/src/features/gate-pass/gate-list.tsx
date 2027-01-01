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
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Pager, RowButton } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import type { Opened } from '../../hooks/use-opened.ts';
import { sinceText } from '../../lib/dates.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './gate-pass.module.css';
import { GateDrawing } from '../../components/gate-drawing.tsx';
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
import { type Clock, OnDutyNow, WorksHere } from './on-duty.tsx';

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

/** Guards come and go while the page is open. */
const REFRESH_MS = 60_000;

const gatesQuery = (page: number) =>
  queryOptions({
    queryKey: [...GATES_KEY, page],
    queryFn: ({ signal }) => fetchGates(page, signal),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  });

export interface GuardPlace {
  /** The names of the gates they work at. */
  readonly worksAt: readonly string[];
  /** Such as `On duty at North Gate, since 6:02 AM`. Left out when they are at no gate now. */
  readonly onDuty: string | undefined;
}

/** Where each guard works and is now, by the guard's id. Left out until it is known. */
export function useGuardPlaces(hasGates: boolean): ReadonlyMap<number, GuardPlace> | undefined {
  const { data, dataUpdatedAt } = useQuery({ ...gatesQuery(1), enabled: hasGates });
  // With more than a page of gates, saying nothing is better than saying half.
  if (data === undefined || data.total > data.items.length) {
    return undefined;
  }
  const places = new Map<number, GuardPlace>();
  for (const { name, guards, onDuty } of data.items) {
    for (const { id } of guards) {
      const known = places.get(id);
      const duty = onDuty.find((one) => one.id === id);
      places.set(id, {
        worksAt: [...(known?.worksAt ?? []), name],
        onDuty:
          duty === undefined
            ? known?.onDuty
            : `On duty at ${name}, since ${sinceText(duty.since, new Date(dataUpdatedAt), data.timeZone)}`,
      });
    }
  }
  return places;
}

/** The gates of an HOA or an estate: what each covers and which guards work there. */
export function GateList({ isEstate, opened }: GateListProps) {
  const [page, setPage] = useState(1);
  const gates = useQuery(gatesQuery(page));
  const items = gates.data?.items ?? [];
  const gate = items.find(({ id }) => id === opened.item);
  const clock = {
    now: new Date(gates.dataUpdatedAt),
    timeZone: gates.data?.timeZone ?? 'UTC',
  };

  return (
    <WithDrawer
      beside={
        opened.item === 'new' || gate !== undefined ? (
          <Drawer label={gate?.name ?? 'Add a gate'} onClose={opened.close}>
            <h2 className={styles.opened}>{gate?.name ?? 'Add a gate'}</h2>
            {gate === undefined ? (
              <EditGate gate={null} isEstate={isEstate} onDone={opened.close} />
            ) : (
              <OneGate
                key={gate.id}
                gate={gate}
                gates={items}
                clock={clock}
                isEstate={isEstate}
                onDone={opened.close}
              />
            )}
          </Drawer>
        ) : items.length === 0 ? null : (
          <DrawerHint>Press a gate to see who is there, or to change it.</DrawerHint>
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
                  clock={clock}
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

/** Who is at a gate. Its form comes only when an admin asks for it. */
function OneGate({
  gate,
  gates,
  clock,
  isEstate,
  onDone,
}: OwnerProps & {
  readonly gate: AdminGate;
  readonly gates: readonly AdminGate[];
  readonly clock: Clock;
  readonly onDone: () => void;
}) {
  const [isChanging, setIsChanging] = useState(false);
  if (isChanging) {
    return <EditGate gate={gate} isEstate={isEstate} onDone={onDone} />;
  }
  return (
    <>
      {gate.guards.length === 0 ? (
        <p className={gateStyles.missing}>No guards yet</p>
      ) : (
        <>
          <OnDutyNow onDuty={gate.onDuty} clock={clock} />
          <h3 className={gateStyles.label}>Works at this gate</h3>
          <WorksHere gate={gate} gates={gates} />
        </>
      )}
      <Button
        kind="secondary"
        onPress={(button) => {
          // This button goes away, and the keyboard would start at the top of the page again.
          button.closest('section')?.focus({ preventScroll: true });
          setIsChanging(true);
        }}
      >
        Change this gate
      </Button>
    </>
  );
}

function GateCard({
  gate,
  clock,
  isEstate,
  isPicked,
  onPress,
}: OwnerProps & {
  readonly gate: AdminGate;
  readonly clock: Clock;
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
          <>
            <OnDutyNow onDuty={gate.onDuty} clock={clock} />
            <p className={gateStyles.guards}>
              Works here: {gate.guards.map(({ name }) => name).join(', ')}
            </p>
          </>
        )}
      </div>
    </li>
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
