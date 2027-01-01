import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Group } from '../../components/group.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { Switch } from '../../components/switch.tsx';
import { generalError } from '../../lib/form.ts';
import { FEATURE_NAMES, HOA_FEATURES, type HoaFeature } from '../../lib/hoa-features.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import {
  type FeatureView,
  fetchFeatureHistory,
  fetchFeatures,
  type StillOpen,
  switchFeature,
} from './hoa-features-api.ts';
import featureStyles from './hoa-features.module.css';

/** What goes with each, and what the HOA notices when it is off. */
const ABOUT: Record<HoaFeature, { readonly line: string; readonly stops: string }> = {
  dues: {
    line: 'Bills, receipts, balances and reminders',
    stops: 'No new bills or reminders go out.',
  },
  gate_passes: {
    line: 'Passes, scanning, guards, gate log and logbook',
    stops: 'Passes stop working at the gate.',
  },
  map: {
    line: 'The village map, finding a lot and the way to it',
    stops: 'Visitors get no route to the house.',
  },
  announcements: {
    line: 'News from the HOA office to residents and guards',
    stops: 'Posts are hidden, and emails of Important posts wait.',
  },
  phone_notifications: {
    line: 'Notifications on the phones of members, admins and guards',
    stops: 'No phone gets a notification. The news in the app and the emails go on.',
  },
};
const OPEN_WORDS: Record<StillOpen['what'], readonly [one: string, many: string]> = {
  unpaid_bills: ['unpaid bill', 'unpaid bills'],
  payments_to_review: ['payment to review', 'payments to review'],
  credit_to_send_back: ['credit to send back', 'credits to send back'],
  active_passes: ['active pass', 'active passes'],
  passes_to_approve: ['pass to approve', 'passes to approve'],
  visitors_inside: ['visitor still inside', 'visitors still inside'],
  lots_on_map: ['lot on the published map', 'lots on the published map'],
  posts_showing: ['announcement showing now', 'announcements showing now'],
  people_with_notifications: ['person with notifications on', 'people with notifications on'],
};
const MOMENT = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

/** In one line, for the list of what there is to do with an HOA. */
export function featuresLine(on: readonly string[]): string {
  const off = HOA_FEATURES.filter((feature) => !on.includes(feature));
  return off.length === 0
    ? 'All on'
    : `Off: ${off.map((feature) => FEATURE_NAMES[feature]).join(', ')}`;
}

/** The switches of one HOA. Turning one off asks first, because it stops at once for everyone there. */
export function HoaFeatures({
  hoaId,
  name,
  hoaKey,
}: {
  readonly hoaId: string;
  readonly name: string;
  /** Where the cache keeps the HOA, which has a line about its features. */
  readonly hoaKey: readonly string[];
}) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const [asking, setAsking] = useState<HoaFeature | null>(null);
  const key = [...hoaKey, 'features'];
  const features = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetchFeatures(hoaId, signal),
  });
  const change = useMutation({
    mutationFn: switchFeature,
    // The key of the HOA begins the keys of its switches and their history.
    onSettled: () => queryClient.invalidateQueries({ queryKey: hoaKey }),
    onSuccess: (_, { feature, isOn }) => {
      setAsking(null);
      sayDone(
        isOn
          ? `Turned on ${FEATURE_NAMES[feature]} for ${name}. Everything from before is back.`
          : `Turned off ${FEATURE_NAMES[feature]} for ${name}.`,
      );
    },
  });
  const warning = generalError(change.error, []);

  return (
    <>
      <p className={styles.intro}>
        What {name} can use. What is off is hidden from everyone there. Nothing is deleted.
      </p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <Loaded query={features}>
        {(all) => (
          <Rows label="Features">
            {all.map((feature) => {
              const { id, isOn } = feature;
              return (
                <Row
                  key={id}
                  title={FEATURE_NAMES[id]}
                  line={ABOUT[id].line}
                  end={
                    <Switch
                      label={FEATURE_NAMES[id]}
                      isOn={isOn}
                      busy={change.isPending}
                      onSwitch={() => {
                        change.reset();
                        if (isOn) {
                          setAsking(asking === id ? null : id);
                        } else {
                          change.mutate({ hoaId, feature: id, isOn: true });
                        }
                      }}
                    />
                  }
                  below={
                    asking === id && isOn ? (
                      <TurnOff
                        feature={feature}
                        name={name}
                        busy={change.isPending}
                        onYes={() => {
                          change.mutate({ hoaId, feature: id, isOn: false });
                        }}
                        onNo={() => {
                          setAsking(null);
                        }}
                      />
                    ) : undefined
                  }
                />
              );
            })}
          </Rows>
        )}
      </Loaded>
      <History hoaId={hoaId} listKey={key} />
      <p className={styles.helper}>
        Members, lots, join requests, contact details and the audit trail are always on.
      </p>
    </>
  );
}

function TurnOff({
  feature: { id, open },
  name,
  busy,
  onYes,
  onNo,
}: {
  readonly feature: FeatureView;
  readonly name: string;
  readonly busy: boolean;
  readonly onYes: () => void;
  readonly onNo: () => void;
}) {
  return (
    <AskFirst
      question={`Turn off ${FEATURE_NAMES[id]} for ${name}?`}
      yes="Turn off"
      busy={busy}
      onYes={onYes}
      onNo={onNo}
    >
      <div className={featureStyles.open}>
        {open.length === 0 ? null : (
          <>
            <p>
              <strong>Still open now</strong>
            </p>
            <ul>
              {open.map(({ what, count }) => (
                <li key={what}>{`${String(count)} ${OPEN_WORDS[what][count === 1 ? 0 : 1]}`}</li>
              ))}
            </ul>
          </>
        )}
        <p>{ABOUT[id].stops} Everyone there stops seeing it at once. Nothing is deleted.</p>
      </div>
    </AskFirst>
  );
}

/** Who turned what on and off, newest first. Nothing until something was. */
function History({ hoaId, listKey }: { readonly hoaId: string; readonly listKey: string[] }) {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: [...listKey, 'history', page],
    queryFn: ({ signal }) => fetchFeatureHistory(hoaId, page, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <Loaded query={history}>
      {({ items, total }) =>
        total === 0 ? null : (
          <Group title="History">
            <Rows label="History">
              {items.map(({ id, feature, isOn, actorName, at }) => (
                <Row
                  key={id}
                  title={`${FEATURE_NAMES[feature]} turned ${isOn ? 'on' : 'off'}`}
                  line={`${actorName} · ${MOMENT.format(at)}`}
                />
              ))}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </Group>
        )
      }
    </Loaded>
  );
}
