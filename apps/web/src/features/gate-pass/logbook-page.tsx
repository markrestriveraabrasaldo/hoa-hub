import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { DateSpanField } from '../../components/date-span-field.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders } from '../../components/rows.tsx';
import { isSearching, SearchPicker } from '../../components/search-picker.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { addDays, localToday, type Span } from '../../lib/calendar.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { meQuery } from '../auth/use-me.ts';
import { fetchGateNames } from './gates-api.ts';
import {
  addLogbookVisit,
  type LogbookInput,
  type LogbookLot,
  type LogbookVisit,
  searchLogbookLots,
} from './logbook-api.ts';
import { dayAndTime } from './pass-times.ts';
import styles from './passes.module.css';

/** How many days after a visit it can still be added. */
const DAYS_LATE = 7;
const FIELDS = ['gateId', 'lotId', 'visitorName', 'cameInAt', 'leftAt'];
type GateName = Awaited<ReturnType<typeof fetchGateNames>>[number];

/** Where an admin copies a visit from the paper logbook, such as after the gate had no connection. */
export function LogbookPage() {
  const [added, setAdded] = useState<LogbookVisit | null>(null);
  const { data: me } = useQuery(meQuery);
  const isEstate = me?.estate !== undefined && me.estate !== null;
  const gates = useQuery({
    queryKey: ['members', 'gates', 'names'],
    queryFn: ({ signal }) => fetchGateNames(signal),
  });
  return (
    <DeskPage
      title="Add logbook visit"
      summary="Copy a visit that the guard wrote on paper. You can do this up to 7 days after it."
      back={{ to: isEstate ? '/gate-log' : '/gate-passes/log', name: 'the gate log' }}
    >
      <Sheets>
        <Sheet title={added === null ? 'From the paper logbook' : 'Visit added'}>
          {added === null ? (
            <Loaded query={gates}>
              {(loaded) =>
                loaded.length === 0 ? (
                  <Note>
                    There is no gate yet to add a visit for. Add one under Guards and gates.
                  </Note>
                ) : (
                  <LogbookForm gates={loaded} onDone={setAdded} />
                )
              }
            </Loaded>
          ) : (
            <Added
              visit={added}
              onNext={() => {
                setAdded(null);
              }}
            />
          )}
        </Sheet>
      </Sheets>
    </DeskPage>
  );
}

function LogbookForm({
  gates,
  onDone,
}: {
  readonly gates: readonly GateName[];
  readonly onDone: (visit: LogbookVisit) => void;
}) {
  const queryClient = useQueryClient();
  const [gateId, setGateId] = useState(gates[0]?.id ?? 0);
  const [lot, setLot] = useState<LogbookLot | null>(null);
  const [today] = useState(() => localToday());
  // The full hour that has begun, because nothing that is still to come was written down.
  const [startTime] = useState(() => `${String(new Date().getHours()).padStart(2, '0')}:00`);
  const [times, setTimes] = useState<Span>({ start: '', end: '' });
  const [lastTry, setLastTry] = useState({ about: '', requestKey: '' });
  const add = useMutation({
    mutationFn: addLogbookVisit,
    gcTime: 0,
    onSuccess: async (visit) => {
      await Promise.all(
        [['audit-trail'], ['gate-log']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      onDone(visit);
    },
  });
  const warning = generalError(add.error, FIELDS);

  const send = (input: LogbookInput) => {
    // The same visit again is the same request. After a correction it is another one.
    const about = JSON.stringify(input);
    const requestKey = about === lastTry.about ? lastTry.requestKey : crypto.randomUUID();
    setLastTry({ about, requestKey });
    add.mutate({ ...input, requestKey });
  };
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (isSearching()) {
          return;
        }
        const form = new FormData(event.currentTarget);
        const leftAt = textOf(form, 'leftAt');
        send({
          gateId,
          lotId: lot?.id ?? null,
          visitorName: textOf(form, 'visitorName'),
          cameInAt: textOf(form, 'cameInAt'),
          leftAt: leftAt === '' ? null : leftAt,
        });
      }}
    >
      <TextField
        label="Visitor’s name"
        name="visitorName"
        type="text"
        autoComplete="off"
        maxLength={100}
        placeholder="As written in the logbook"
        error={fieldError(add.error, 'visitorName')}
      />
      <ChoiceField
        label="Gate"
        name="gateId"
        choices={gates.map(({ id, name }) => ({ value: String(id), label: name }))}
        onPick={(value) => {
          setGateId(Number(value));
          // Another gate can be for other lots.
          setLot(null);
        }}
        error={fieldError(add.error, 'gateId')}
      />
      <SearchPicker
        key={gateId}
        searchLabel="Find the lot"
        placeholder="Lot number or phase"
        hint="The lot they visited"
        legend="Lot"
        name="lotId"
        nouns={['lot', 'lots']}
        queryKey={['lots', 'for-logbook', String(gateId)]}
        find={(search, signal) => searchLogbookLots(gateId, search, signal)}
        labelOf={({ name, hoaName }) => `${name} · ${hoaName}`}
        picked={lot}
        onPick={setLot}
        error={fieldError(add.error, 'lotId')}
      />
      <DateSpanField
        start={{ label: 'Came in', name: 'cameInAt', error: fieldError(add.error, 'cameInAt') }}
        end={{ label: 'Went out', name: 'leftAt', error: fieldError(add.error, 'leftAt') }}
        value={times}
        onChange={setTimes}
        today={today}
        startTime={startTime}
        first={addDays(today, -DAYS_LATE)}
        last={today}
        days={1}
        noEnd={{ button: 'The guard did not write it', shown: 'Not written' }}
      />
      <p className={styles.helper}>Leave Went out empty if the logbook doesn’t say.</p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <Button busy={add.isPending}>Add visit</Button>
    </form>
  );
}

function Added({ visit, onNext }: { readonly visit: LogbookVisit; readonly onNext: () => void }) {
  const { timeZone, leftAt } = visit;
  return (
    <div className={styles.form}>
      <output>
        <span className={`${styles.stamp} ${styles.waiting} ${styles.fromLogbook}`}>
          From logbook
        </span>
      </output>
      <Leaders
        items={[
          { label: 'Visitor', value: visit.visitorName },
          { label: 'Lot', value: `${visit.lotName} · ${visit.hoaName}` },
          { label: 'Gate', value: visit.gate },
          { label: 'Came in', value: dayAndTime(visit.cameInAt, timeZone) },
          { label: 'Left', value: leftAt === null ? 'Not written' : dayAndTime(leftAt, timeZone) },
        ]}
      />
      <Button onPress={onNext}>Add another visit</Button>
    </div>
  );
}
